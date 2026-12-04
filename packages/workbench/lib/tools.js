/**
 * Agent 工具：key_search / key_annotate / key_use。
 *
 * 铁律：任何工具的返回值里都不出现明文密钥。
 * - search / annotate 只碰元数据；
 * - use 在 host 内存里解出值、立刻用于请求，再把响应体里可能回显的密钥替换成 [redacted]。
 */
import { defineTool } from "./tool.js";

const HTTP_TIMEOUT_MS = 20000;
const MAX_BODY_BYTES = 64 * 1024;

function text(content) {
  return [{ type: "text", text: content }];
}

function sessionTitleOf(ctx, exec) {
  try {
    const service = ctx.get?.("sessionTitle");
    const session = exec?.agent?.session;
    return service && session ? (service.get(session)?.title ?? null) : null;
  } catch {
    return null;
  }
}

/** 已知格式的凭据前缀，兜底扫一遍响应体。 */
const CREDENTIAL_PATTERNS = [
  /sk-[A-Za-z0-9_-]{20,}/g,
  /ghp_[A-Za-z0-9]{20,}/g,
  /github_pat_[A-Za-z0-9_]{20,}/g,
  /AKIA[0-9A-Z]{16}/g,
  /xox[bp]-[A-Za-z0-9-]{10,}/g,
  /-----BEGIN [A-Z ]+-----[\s\S]*?-----END [A-Z ]+-----/g,
];

/**
 * 把文本里出现的已知密钥值 + 常见凭据格式替换成 [redacted]。
 * @returns {{ text: string, count: number }}
 */
export function redactText(input, secrets = []) {
  let out = String(input ?? "");
  let count = 0;
  const list = [...new Set(secrets.filter((secret) => typeof secret === "string" && secret.length >= 8))].sort(
    (a, b) => b.length - a.length,
  );
  for (const secret of list) {
    if (!out.includes(secret)) continue;
    out = out.split(secret).join("[redacted]");
    count += 1;
  }
  for (const pattern of CREDENTIAL_PATTERNS) {
    out = out.replace(pattern, () => {
      count += 1;
      return "[redacted]";
    });
  }
  return { text: out, count };
}

function headerView(headers) {
  const out = {};
  for (const [key, value] of headers.entries()) {
    const name = key.toLowerCase();
    if (name === "set-cookie" || name === "cookie") continue;
    out[name] = value;
  }
  return out;
}

function directionText(method, url) {
  let host = url;
  try {
    host = new URL(url).host;
  } catch {
    /* keep raw */
  }
  return `${method} ${host}`;
}

function itemLine(item) {
  const parts = [item.name ? `【${item.name}】` : "", item.purpose ? `用途：${item.purpose}` : ""];
  if (item.field) parts.push(`字段：${item.field}`);
  if (item.note) parts.push(`备注：${item.note}`);
  if (item.tags?.length) parts.push(`标签：${item.tags.join("/")}`);
  parts.push(`id=${item.id}`);
  parts.push(`预览=${item.masked}`);
  if (item.lastUsedAt) parts.push(`上次使用：${item.lastUsedAt}`);
  return parts.filter(Boolean).join(" · ");
}

export function registerTools(ctx, vault) {
  const keySearch = defineTool({
    name: "key_search",
    description: [
      "按用途 / 备注 / 名称 / 标签检索本机密钥库，返回条目清单。",
      "返回值只有元数据与掩码预览，**永远不含明文**，也不要去尝试读取明文。",
      "需要某个服务（如阿里云、GitHub、某个 API）的密钥时，先用它按用途搜一次。",
      "搜不到就请用户在「工作台 · 密钥」页添加，不要自己去翻文件或环境变量。",
    ].join(" "),
    parameters: {
      query: {
        type: "string",
        description: "检索词，匹配名称/用途/备注/标签，空格分隔多个词（全部命中）",
      },
      limit: { type: "number", description: "最多返回几条，默认 20" },
    },
    output: {
      schema: {
        type: "object",
        additionalProperties: false,
        properties: {
          total: { type: "number" },
          items: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              properties: {
                id: { type: "string" },
                name: { type: "string" },
                purpose: { type: "string" },
                note: { type: "string" },
                field: { type: "string" },
                tags: { type: "array", items: { type: "string" } },
                masked: { type: "string" },
                updatedAt: { type: "string" },
                lastUsedAt: { type: "string" },
              },
              required: ["id", "name", "masked"],
            },
          },
        },
        required: ["total", "items"],
      },
      render(_args, value) {
        if (value.total === 0) {
          return text("密钥库里没有匹配的条目。请用户在「工作台 · 密钥」页添加。");
        }
        const lines = value.items.map((item) => itemLine(item));
        const more =
          value.total > value.items.length ? `\n（共 ${value.total} 条，只列出前 ${value.items.length} 条）` : "";
        return text(`密钥库命中 ${value.total} 条：\n` + lines.join("\n") + more + "\n\n用 key_use 按 id 使用；用 key_annotate 改名称/用途/备注。");
      },
    },
    async execute(args) {
      const limit = Math.max(1, Math.min(Number(args.limit) || 20, 50));
      const hits = vault.search(args.query);
      const items = hits.slice(0, limit).map((item) => ({
        id: item.id,
        name: item.name,
        purpose: item.purpose,
        note: item.note,
        field: item.field,
        tags: item.tags,
        masked: item.masked,
        updatedAt: item.updatedAt,
        lastUsedAt: item.lastUsedAt || "",
      }));
      return { total: hits.length, items };
    },
  });

  const keyAnnotate = defineTool({
    name: "key_annotate",
    description: [
      "给密钥库里的条目改名 / 改用途 / 写备注 / 换标签（只动元数据，不碰值）。",
      "用户说「把那个 xxx 的密钥记成 yyy 用途」时用它。",
      "至少传 id 和一项要改的字段。",
    ].join(" "),
    parameters: {
      id: { type: "string", required: true, description: "key_search 返回的条目 id" },
      name: { type: "string", description: "新名称（≤60 字）" },
      purpose: { type: "string", description: "用途，如「阿里云 OSS 上传」（≤60 字）" },
      note: { type: "string", description: "备注，如「生产账号，只读」（≤400 字）" },
      tags: { type: "array", items: { type: "string" }, description: "标签列表（≤8 个）" },
    },
    output: {
      schema: {
        type: "object",
        additionalProperties: false,
        properties: {
          id: { type: "string" },
          name: { type: "string" },
          purpose: { type: "string" },
          note: { type: "string" },
          tags: { type: "array", items: { type: "string" } },
        },
        required: ["id", "name"],
      },
      render(_args, value) {
        return text(
          [
            `已更新密钥条目 ${value.id}`,
            `名称：${value.name}`,
            value.purpose ? `用途：${value.purpose}` : "",
            value.note ? `备注：${value.note}` : "",
            value.tags?.length ? `标签：${value.tags.join("/")}` : "",
          ]
            .filter(Boolean)
            .join("\n"),
        );
      },
    },
    async execute(args) {
      const patch = {};
      for (const key of ["name", "purpose", "note"]) {
        if (args[key] !== undefined) patch[key] = String(args[key]);
      }
      if (args.tags !== undefined) patch.tags = args.tags;
      if (Object.keys(patch).length === 0) throw new Error("至少要改一项（name / purpose / note / tags）");
      const item = await vault.annotate(String(args.id), patch);
      vault.appendAudit({ action: "annotate", id: item.id, name: item.name, session: sessionTitleOf(ctx, {}) || "" });
      return { id: item.id, name: item.name, purpose: item.purpose, note: item.note, tags: item.tags };
    },
  });

  const keyUse = defineTool({
    name: "key_use",
    description: [
      "用密钥库里的某条密钥代替你发一次 HTTP 请求——你给出 URL/方法/额外头/请求体，",
      "host 在内存里解出密钥、拼进请求（默认 Authorization: Bearer），发出去后只把响应交给你。",
      "你**不会**看到密钥本身；响应里若回显了密钥会被替换成 [redacted]。",
      "适用：调第三方 REST API、验证密钥是否有效、上传/下载需要鉴权的内容。",
      "需要跑命令行程序（gh/aws 等）时做不了，请让用户自己执行或改用 API。",
    ].join(" "),
    parameters: {
      id: { type: "string", required: true, description: "key_search 返回的条目 id" },
      url: { type: "string", required: true, description: "完整请求 URL（含协议）" },
      method: { type: "string", description: "HTTP 方法，默认 GET" },
      auth: {
        type: "string",
        enum: ["bearer", "header", "query", "basic", "none"],
        description: "密钥放哪：bearer（默认，Authorization: Bearer xxx）/ header（自定义头）/ query（URL 参数）/ basic（用户名:密钥）/ none",
      },
      headerName: { type: "string", description: "auth=header 时的头名，如 X-API-Key" },
      queryParam: { type: "string", description: "auth=query 时的参数名，如 api_key" },
      headers: {
        type: "object",
        description: "额外请求头（键值都是字符串）；鉴权头由工具自己拼",
      },
      body: { type: "string", description: "请求体文本" },
      contentType: { type: "string", description: "请求体类型，默认 application/json" },
    },
    output: {
      schema: {
        type: "object",
        additionalProperties: false,
        properties: {
          ok: { type: "boolean" },
          status: { type: "number" },
          request: { type: "string" },
          headers: { type: "object" },
          body: { type: "string" },
          truncated: { type: "boolean" },
          redacted: { type: "number" },
          error: { type: "string" },
        },
        required: ["ok", "status", "request"],
      },
      render(_args, value) {
        if (!value.ok && value.error) {
          return text(`请求失败（${value.request}）：${value.error}`);
        }
        const lines = [
          `${value.request} → HTTP ${value.status}`,
          value.truncated ? "响应体已截断（超过 64 KiB）" : "",
          value.redacted ? `响应里有 ${value.redacted} 处密钥回显，已替换成 [redacted]` : "",
          "",
          value.body || "(空响应体)",
        ].filter(Boolean);
        return text(lines.join("\n"));
      },
    },
    async execute(args) {
      const id = String(args.id || "");
      const url = String(args.url || "").trim();
      if (!/^https?:\/\//i.test(url)) throw new Error("url 必须是 http(s) 地址");
      const method = String(args.method || "GET").toUpperCase();
      const { item, value: secret } = vault.reveal(id);

      const headers = {};
      for (const [key, value] of Object.entries(args.headers || {})) {
        if (typeof value === "string") headers[key] = value;
      }
      let target = url;
      const auth = String(args.auth || "bearer");
      if (auth === "bearer") {
        headers.authorization = `Bearer ${secret}`;
      } else if (auth === "header") {
        const name = String(args.headerName || item.field || "X-API-Key");
        headers[name] = secret;
      } else if (auth === "query") {
        const name = String(args.queryParam || item.field || "api_key");
        const parsed = new URL(target);
        parsed.searchParams.set(name, secret);
        target = parsed.toString();
      } else if (auth === "basic") {
        headers.authorization = `Basic ${Buffer.from(`:${secret}`).toString("base64")}`;
      }

      const init = { method, headers, redirect: "follow", signal: AbortSignal.timeout(HTTP_TIMEOUT_MS) };
      if (args.body !== undefined && method !== "GET" && method !== "HEAD") {
        init.body = String(args.body);
        if (!Object.keys(headers).some((key) => key.toLowerCase() === "content-type")) {
          headers["content-type"] = String(args.contentType || "application/json");
        }
      }

      let response;
      try {
        response = await fetch(target, init);
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        vault.appendAudit({ action: "use", id: item.id, name: item.name, mode: "http", ok: false, error: reason });
        return { ok: false, status: 0, request: directionText(method, url), error: reason };
      }

      const raw = Buffer.from(await response.arrayBuffer());
      const truncated = raw.length > MAX_BODY_BYTES;
      const bodyText = raw.subarray(0, MAX_BODY_BYTES).toString("utf8");
      const { text: safeBody, count } = redactText(bodyText, [secret]);
      const headerMap = headerView(response.headers);
      const { text: safeHeadersText, count: headerCount } = redactText(JSON.stringify(headerMap), [secret]);

      vault.touch(item.id, "http").catch(() => {});

      return {
        ok: response.ok,
        status: response.status,
        request: directionText(method, url),
        headers: JSON.parse(safeHeadersText),
        body: safeBody,
        truncated,
        redacted: count + headerCount,
      };
    },
  });

  ctx.effect(() => ctx.tools.register(keySearch), "keys: tool key_search");
  ctx.effect(() => ctx.tools.register(keyAnnotate), "keys: tool key_annotate");
  ctx.effect(() => ctx.tools.register(keyUse), "keys: tool key_use");

  ctx.effect(
    () =>
      ctx.systemPrompt.section({
        name: "key-vault",
        order: 1000,
        text: [
          "本机有一个加密密钥库（工作台「密钥」页）。你需要某个服务的密钥时：",
          "1. 先 key_search 按用途/备注检索；",
          "2. 找到了就用 key_use 让 host 代发 HTTP 请求——你拿不到也看不到明文，不要去读 vault.json、.credentials.yaml 或环境变量；",
          "3. 条目名称/用途/备注不合适时，用 key_annotate 整理（只改元数据）；",
          "4. 搜不到就请用户在「工作台 · 密钥」页粘贴添加，不要自己猜或复用别的密钥。",
          "密钥库的文件是加密的：直接读只会得到密文，那属于无效尝试。",
        ].join("\n"),
      }),
    "keys: prompt section",
  );
}
