/**
 * Host half of the workbench shell.
 *
 * Two duties:
 *  1. One-click restart: stops the running web host and lets an external
 *     supervisor start it again, so the current page simply reconnects. Only
 *     offered when such a supervisor is actually present — exiting without one
 *     would strand the user with a dead server.
 *  2. Key vault: encrypted local secret storage plus the agent-facing tools
 *     (key_search / key_annotate / key_use). Values never leave the host in
 *     plaintext; endpoints under /wb/workbench/keys/* are local-only.
 */
import { execSync } from 'node:child_process';
import { createVault } from './lib/vault.js';
import { registerTools } from './lib/tools.js';
import { selfTest } from './lib/dpapi.js';

/** Supervisor that can start the host again, resolved per platform. */
function resolveSupervisor() {
  const command = process.env.DSH_RESTART_CMD || '';
  if (command) return { kind: 'command', command };
  if (process.platform !== 'win32') return null;
  // No default task name: this package ships to other machines, where the
  // author's scheduled task does not exist. Enable the button by setting
  // DSH_RESTART_TASK (a Windows scheduled task name) or DSH_RESTART_CMD
  // (any command that starts the host again).
  const task = process.env.DSH_RESTART_TASK || '';
  if (!task) return null;
  try {
    execSync(`schtasks /query /tn ${JSON.stringify(task)}`, { windowsHide: true, stdio: 'ignore' });
    return { kind: 'task', task };
  } catch (_error) {
    return null;
  }
}

function startSupervisor(supervisor) {
  if (supervisor.kind === 'command') {
    execSync(supervisor.command, { windowsHide: true, stdio: 'ignore' });
    return;
  }
  execSync(`schtasks /run /tn ${JSON.stringify(supervisor.task)}`, { windowsHide: true, stdio: 'ignore' });
}

export const inject = ['webServer', 'tools', 'systemPrompt'];

const LOOPBACK = /^(::1|127\.0\.0\.1|::ffff:127\.0\.0\.1)$/;

function send(res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(body));
}

function ok(res, payload) {
  send(res, 200, { ok: true, at: Date.now(), ...payload });
}

function fail(res, error, status = 400) {
  send(res, status, { ok: false, error: error instanceof Error ? error.message : String(error) });
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 256 * 1024) throw new Error('请求体过大');
    chunks.push(chunk);
  }
  if (chunks.length === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new Error('请求体不是合法 JSON');
  }
}

export function apply(ctx) {
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/wb/workbench/restart',
    async handler(req, res) {
      const remote = req.socket && req.socket.remoteAddress ? req.socket.remoteAddress : '';
      const local = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
      if (!local) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('restart is local-only\n');
        return;
      }
      // 只接受 POST：GET 不应该触发重启。
      if (req.method !== 'POST') {
        res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('method not allowed\n');
        return;
      }
      // Refuse without a supervisor: exiting here would leave no server behind.
      const supervisor = resolveSupervisor();
      if (!supervisor) {
        res.writeHead(409, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({
          ok: false,
          reason: 'no-supervisor',
          hint: '这台机器上没有可用的重启管理器，请手动重启 DSH Web。',
        }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, restarting: true, etaSeconds: 300 }));
      setTimeout(() => {
        try { startSupervisor(supervisor); } catch (_e) { /* best effort */ }
        process.exit(0);
      }, 300);
    },
  }), 'workbench: restart route');

  // ── 密钥库 ────────────────────────────────────────────────────────────
  const vault = createVault();

  let dpapiState = { ok: false, error: '' };
  try {
    dpapiState = { ok: selfTest(), error: '' };
    if (!dpapiState.ok) dpapiState.error = 'DPAPI 自检未通过';
  } catch (error) {
    dpapiState = { ok: false, error: error instanceof Error ? error.message : String(error) };
  }

  registerTools(ctx, vault);

  function route(path, handler) {
    return ctx.effect(
      () =>
        ctx.webServer.register({
          kind: 'exact',
          path,
          handler: async (req, res) => {
            const remote = req.socket && req.socket.remoteAddress ? req.socket.remoteAddress : '';
            if (!LOOPBACK.test(remote)) return fail(res, '只允许本机访问', 403);
            try {
              await handler(req, res);
            } catch (error) {
              fail(res, error);
            }
          },
        }),
      `workbench: ${path}`,
    );
  }

  route('/wb/workbench/keys/list', async (_req, res) => {
    ok(res, { items: vault.list(), stats: vault.stats(), dpapi: dpapiState });
  });

  route('/wb/workbench/keys/audit', async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const limit = Number(url.searchParams.get('limit')) || 100;
    ok(res, { records: vault.audit(limit) });
  });

  route('/wb/workbench/keys/add', async (req, res) => {
    const body = await readJson(req);
    const item = await vault.add({
      name: body.name,
      purpose: body.purpose,
      note: body.note,
      tags: body.tags,
      field: body.field,
      value: body.value,
    });
    vault.appendAudit({ action: 'add', id: item.id, name: item.name, session: 'workbench' });
    ok(res, { item });
  });

  route('/wb/workbench/keys/replace', async (req, res) => {
    const body = await readJson(req);
    const item = await vault.replace(String(body.id || ''), String(body.value || ''));
    vault.appendAudit({ action: 'replace', id: item.id, name: item.name, session: 'workbench' });
    ok(res, { item });
  });

  route('/wb/workbench/keys/annotate', async (req, res) => {
    const body = await readJson(req);
    const patch = {};
    for (const key of ['name', 'purpose', 'note', 'field']) {
      if (body[key] !== undefined) patch[key] = String(body[key]);
    }
    if (body.tags !== undefined) patch.tags = body.tags;
    const item = await vault.annotate(String(body.id || ''), patch);
    vault.appendAudit({ action: 'annotate', id: item.id, name: item.name, session: 'workbench' });
    ok(res, { item });
  });

  route('/wb/workbench/keys/remove', async (req, res) => {
    const body = await readJson(req);
    const item = await vault.remove(String(body.id || ''));
    vault.appendAudit({ action: 'remove', id: item.id, name: item.name, session: 'workbench' });
    ok(res, { item });
  });
}
