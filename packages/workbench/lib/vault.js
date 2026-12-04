/**
 * 密钥库（vault）读写层。
 *
 * 落盘位置：`$DSH_HOME/key-vault/`（默认 `~/.dsh/key-vault/`）
 *   vault.json  —— 条目元数据 + DPAPI 密文（只有 cipher 是机密）
 *   audit.jsonl —— 使用审计（时间/条目/动作/结果，绝不含值）
 *
 * 设计要点：
 * 1. 值只以 DPAPI 密文形式存在，`list()` 返回的视图里没有 cipher、也没有明文；
 * 2. 掩码在写入时算好存进 `masked`，列表与检索都不需要解密；
 * 3. 只有在「使用」的那一刻才 `reveal()` 解密，且调用方绝不把它交给模型；
 * 4. 原子写（tmp + rename）+ 进程内串行，避免并发写互相覆盖。
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { protect, unprotect } from "./dpapi.js";

const VAULT_VERSION = 1;
const MAX_VALUE_BYTES = 16 * 1024;
const MAX_AUDIT_LINES = 500;
const NAME_MAX = 60;
const PURPOSE_MAX = 60;
const NOTE_MAX = 400;
const FIELD_MAX = 64;

export function defaultDir() {
  const home = process.env.DSH_HOME || path.join(os.homedir(), ".dsh");
  return path.join(home, "key-vault");
}

/** 按官方 credentials 掩码规则生成预览：标识 + 5 位可见 + 圆点 + 末 4 位。 */
export function maskValue(value) {
  const chars = Array.from(String(value));
  const sep = chars.findIndex((c) => c === "-" || c === "_");
  const providerEnd = sep + 1;
  const hidden = chars.length - providerEnd - 5 - 4;
  if (hidden < 8) return "•".repeat(Math.min(chars.length, 32));
  // 长值（PEM 证书、很长的 token）只露首尾，中间固定一小段，否则一行几百个点会撑爆页面。
  const shown = Math.min(hidden, 24);
  const suffix = hidden > shown ? `…(${hidden})` : "";
  return (
    chars.slice(0, providerEnd + 5).join("") +
    "•".repeat(shown) +
    suffix +
    chars.slice(-4).join("")
  );
}

function oneLine(value, max) {
  const text = String(value ?? "").replace(/[\r\n\t]+/g, " ").trim();
  return text.length > max ? text.slice(0, max) : text;
}

function cleanTags(tags) {
  const list = Array.isArray(tags) ? tags : [];
  const out = [];
  for (const tag of list) {
    const text = oneLine(tag, 20);
    if (text && !out.includes(text)) out.push(text);
    if (out.length >= 8) break;
  }
  return out;
}

/** 名称 → 稳定 id：ASCII 走 slug，中文等非 ASCII 走短 hash 后缀。 */
function makeId(name, taken) {
  const raw = String(name || "").toLowerCase();
  const slug = raw
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  let base = slug && /^[a-z0-9]/.test(slug) ? slug : "key";
  if (base === "key" || base.length < 2) {
    const digest = crypto.createHash("sha1").update(raw || "key").digest("hex").slice(0, 6);
    base = `key-${digest}`;
  }
  let id = base;
  let n = 2;
  while (taken.has(id)) {
    id = `${base}-${n}`;
    n += 1;
  }
  return id;
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  return dir;
}

function writeAtomic(file, text) {
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, text, { encoding: "utf8", mode: 0o600 });
  fs.renameSync(tmp, file);
}

function emptyState() {
  return { version: VAULT_VERSION, items: [] };
}

export function createVault(options = {}) {
  const dir = ensureDir(options.dir || defaultDir());
  const vaultFile = path.join(dir, "vault.json");
  const auditFile = path.join(dir, "audit.jsonl");
  let queue = Promise.resolve();
  /** 串行化所有写操作（单进程内够用；跨进程不考虑）。 */
  function serial(task) {
    const run = queue.then(task, task);
    queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  function readState() {
    try {
      const raw = fs.readFileSync(vaultFile, "utf8");
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return emptyState();
      const items = Array.isArray(parsed.items) ? parsed.items.filter((item) => item && typeof item.id === "string") : [];
      return { version: VAULT_VERSION, items };
    } catch (error) {
      if (error && error.code === "ENOENT") return emptyState();
      throw new Error(`密钥库读取失败：${error instanceof Error ? error.message : String(error)}`);
    }
  }

  function writeState(state) {
    writeAtomic(vaultFile, JSON.stringify(state, null, 2) + "\n");
    return state;
  }

  /** 对外视图：去掉 cipher，只留可公开的元数据。 */
  function view(item) {
    return {
      id: item.id,
      name: item.name,
      purpose: item.purpose,
      note: item.note,
      tags: item.tags ?? [],
      field: item.field,
      masked: item.masked,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      lastUsedAt: item.lastUsedAt ?? null,
      uses: item.uses ?? 0,
    };
  }

  function sorted(items) {
    return [...items].sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
  }

  function list() {
    return sorted(readState().items).map(view);
  }

  /** 按用途/备注/名称/标签检索；空格分词，全部命中才返回。 */
  function search(query) {
    const terms = String(query || "")
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    const items = sorted(readState().items);
    if (terms.length === 0) return items.map(view);
    return items
      .filter((item) => {
        const haystack = [item.name, item.purpose, item.note, item.field, ...(item.tags ?? [])]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return terms.every((term) => haystack.includes(term));
      })
      .map(view);
  }

  function find(id) {
    return readState().items.find((item) => item.id === id);
  }

  function get(id) {
    const item = find(id);
    if (!item) return null;
    return view(item);
  }

  function add(input = {}) {
    return serial(() => {
      const name = oneLine(input.name, NAME_MAX);
      if (!name) throw new Error("名称不能为空");
      const value = typeof input.value === "string" ? input.value : "";
      if (!value.trim()) throw new Error("密钥不能为空（要删除请用移除）");
      if (Buffer.byteLength(value, "utf8") > MAX_VALUE_BYTES) throw new Error("密钥过长（上限 16 KiB）");

      const state = readState();
      const taken = new Set(state.items.map((item) => item.id));
      const now = new Date().toISOString();
      const item = {
        id: makeId(name, taken),
        name,
        purpose: oneLine(input.purpose, PURPOSE_MAX),
        note: oneLine(input.note, NOTE_MAX),
        tags: cleanTags(input.tags),
        field: oneLine(input.field, FIELD_MAX),
        cipher: protect(value).toString("base64"),
        masked: maskValue(value),
        createdAt: now,
        updatedAt: now,
        lastUsedAt: null,
        uses: 0,
      };
      state.items.push(item);
      writeState(state);
      return view(item);
    });
  }

  function replace(id, value) {
    return serial(() => {
      if (!value.trim()) throw new Error("密钥不能为空（要删除请用移除）");
      if (Buffer.byteLength(value, "utf8") > MAX_VALUE_BYTES) throw new Error("密钥过长（上限 16 KiB）");
      const state = readState();
      const item = state.items.find((entry) => entry.id === id);
      if (!item) throw new Error(`没有这条密钥：${id}`);
      item.cipher = protect(value).toString("base64");
      item.masked = maskValue(value);
      item.updatedAt = new Date().toISOString();
      writeState(state);
      return view(item);
    });
  }

  function annotate(id, patch = {}) {
    return serial(() => {
      const state = readState();
      const item = state.items.find((entry) => entry.id === id);
      if (!item) throw new Error(`没有这条密钥：${id}`);
      if (patch.name !== undefined) {
        const name = oneLine(patch.name, NAME_MAX);
        if (!name) throw new Error("名称不能为空");
        item.name = name;
      }
      if (patch.purpose !== undefined) item.purpose = oneLine(patch.purpose, PURPOSE_MAX);
      if (patch.note !== undefined) item.note = oneLine(patch.note, NOTE_MAX);
      if (patch.field !== undefined) item.field = oneLine(patch.field, FIELD_MAX);
      if (patch.tags !== undefined) item.tags = cleanTags(patch.tags);
      item.updatedAt = new Date().toISOString();
      writeState(state);
      return view(item);
    });
  }

  function remove(id) {
    return serial(() => {
      const state = readState();
      const index = state.items.findIndex((entry) => entry.id === id);
      if (index < 0) throw new Error(`没有这条密钥：${id}`);
      const [removed] = state.items.splice(index, 1);
      writeState(state);
      return view(removed);
    });
  }

  /**
   * 解出明文，仅供 host 内部「使用」时调用。
   * 调用方必须保证：不写日志、不进工具输出、不返回给模型。
   */
  function reveal(id) {
    const item = find(id);
    if (!item) throw new Error(`没有这条密钥：${id}`);
    return { item: view(item), value: unprotect(Buffer.from(item.cipher, "base64")) };
  }

  function touch(id, mode) {
    return serial(() => {
      const state = readState();
      const item = state.items.find((entry) => entry.id === id);
      if (!item) return null;
      item.lastUsedAt = new Date().toISOString();
      item.uses = (item.uses ?? 0) + 1;
      writeState(state);
      appendAudit({ action: "use", id, name: item.name, mode: mode || "" });
      return view(item);
    });
  }

  function appendAudit(entry) {
    try {
      const line = JSON.stringify({ at: new Date().toISOString(), ...entry }) + "\n";
      fs.appendFileSync(auditFile, line, { encoding: "utf8", mode: 0o600 });
    } catch {
      /* 审计失败不影响主流程 */
    }
  }

  function audit(limit = 100) {
    try {
      const raw = fs.readFileSync(auditFile, "utf8");
      const lines = raw.split("\n").filter(Boolean);
      const tail = lines.slice(-Math.max(1, Math.min(limit, MAX_AUDIT_LINES)));
      return tail
        .map((line) => {
          try {
            return JSON.parse(line);
          } catch {
            return null;
          }
        })
        .filter(Boolean)
        .reverse();
    } catch (error) {
      if (error && error.code === "ENOENT") return [];
      return [];
    }
  }

  function stats() {
    const items = readState().items;
    return { count: items.length, used: items.filter((item) => item.lastUsedAt).length, dir };
  }

  return {
    dir,
    vaultFile,
    list,
    search,
    get,
    add,
    replace,
    annotate,
    remove,
    reveal,
    touch,
    audit: (limit) => audit(limit),
    appendAudit,
    stats,
  };
}
