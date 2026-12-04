/**
 * 纯 Node 测试（不启动 DSH）：DPAPI、vault 读写、掩码、输出脱敏。
 * 跑法：node test/vault.test.mjs
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { selfTest } from "../lib/dpapi.js";
import { createVault, maskValue } from "../lib/vault.js";
import { redactText } from "../lib/tools.js";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dsh-keys-test-"));
const vault = createVault({ dir });
let passed = 0;
const check = async (label, fn) => {
  await fn();
  passed += 1;
  console.log(`ok - ${label}`);
};

// 1. DPAPI 自检
await check("DPAPI 加解密往返", async () => {
  assert.equal(selfTest(), true);
});

// 2. 掩码规则
await check("掩码：带前缀的长密钥露出标识+5+4", async () => {
  const masked = maskValue("sk-proj-abcdefghijklmnopqrstuvwxyz0123456789");
  assert.ok(masked.startsWith("sk-proj-"));
  assert.ok(masked.includes("•"));
  assert.ok(masked.endsWith("6789"));
});
await check("掩码：没有分隔符的短串整串遮挡", async () => {
  const masked = maskValue("hunter2");
  assert.equal(masked, "•••••••");
});
await check("掩码：长串也用圆点，不泄露原文", async () => {
  const raw = "0123456789abcdef0123456789abcdef";
  const masked = maskValue(raw);
  assert.ok(!masked.includes(raw));
});
check("掩码：超长值（PEM 证书）长度有上限，不撑爆页面", async () => {
  const pem = "-----BEGIN CERTIFICATE-----\n" + "A".repeat(900) + "\n-----END CERTIFICATE-----\n";
  const masked = maskValue(pem);
  assert.ok(masked.length <= 50, `掩码长度 ${masked.length} 超过上限`);
  assert.ok(masked.includes("…("), "超长值应标注被隐藏的码点数");
});

// 3. 新增 → 落盘加密
const secret = "sk-test-守护进程-9f8e7d6c5b4a3210";
let created;
await check("新增条目", async () => {
  created = await vault.add({
    name: "阿里云 OSS",
    purpose: "对象存储上传",
    note: "生产账号，只读",
    field: "ACCESS_KEY_ID",
    tags: ["云", "上传"],
    value: secret,
  });
  assert.equal(created.name, "阿里云 OSS");
  assert.ok(created.id);
});

await check("vault.json 里搜不到明文，只有密文", async () => {
  const raw = fs.readFileSync(vault.vaultFile, "utf8");
  assert.ok(!raw.includes(secret), "文件里出现了明文密钥");
  // 掩码会故意露出标识 + 5 + 末 4 位（官方 credentials 同规则），但整串明文必须不在文件里
  assert.ok(raw.includes("cipher"), "没有 cipher 字段");
  const parsed = JSON.parse(raw);
  assert.ok(parsed.items[0].cipher.length > 20);
});

await check("list 视图不含 cipher、不含明文", async () => {
  const items = vault.list();
  assert.equal(items.length, 1);
  assert.equal(items[0].cipher, undefined);
  assert.equal(items[0].value, undefined);
  assert.ok(items[0].masked.includes("•"));
  assert.ok(!JSON.stringify(items).includes(secret));
});

await check("按用途检索命中", async () => {
  assert.equal(vault.search("上传").length, 1);
  assert.equal(vault.search("对象存储").length, 1);
  assert.equal(vault.search("不存在的东西").length, 0);
  assert.equal(vault.search("").length, 1);
});

await check("多词检索要求全部命中", async () => {
  assert.equal(vault.search("阿里云 生产").length, 1);
  assert.equal(vault.search("阿里云 不存在").length, 0);
});

await check("改名/备注只动元数据", async () => {
  const updated = await vault.annotate(created.id, { name: "阿里云 OSS（生产）", note: "只读，别拿去写" });
  assert.equal(updated.name, "阿里云 OSS（生产）");
  const revealed = vault.reveal(created.id);
  assert.equal(revealed.value, secret, "改元数据影响了密钥值");
});

await check("替换密钥后旧值失效、新值可用", async () => {
  const next = "sk-new-value-0123456789abcdef";
  await vault.replace(created.id, next);
  assert.equal(vault.reveal(created.id).value, next);
  const raw = fs.readFileSync(vault.vaultFile, "utf8");
  assert.ok(!raw.includes(next));
  assert.ok(!raw.includes(secret));
});

await check("同名条目自动加后缀，不覆盖", async () => {
  const second = await vault.add({ name: "阿里云 OSS（生产）", value: "another-secret-value-123456" });
  assert.notEqual(second.id, created.id);
  assert.equal(vault.list().length, 2);
});

await check("审计记录不含值", async () => {
  await vault.touch(created.id, "http");
  const records = vault.audit(10);
  assert.ok(records.length >= 1);
  const dumped = JSON.stringify(records);
  assert.ok(!dumped.includes(secret));
  assert.ok(!dumped.includes("sk-new-value"));
});

await check("删除条目", async () => {
  await vault.remove(created.id);
  assert.equal(vault.get(created.id), null);
  assert.throws(() => vault.reveal(created.id));
});

// 4. 输出脱敏
await check("redactText 替换精确值", async () => {
  const out = redactText(`key is ${secret} ok`, [secret]);
  assert.equal(out.count, 1);
  assert.ok(!out.text.includes(secret));
  assert.ok(out.text.includes("[redacted]"));
});

await check("redactText 兜底常见格式", async () => {
  const out = redactText("token=ghp_abcdefghijklmnopqrstuvwxyz123456", []);
  assert.ok(!out.text.includes("ghp_"));
  assert.ok(out.count >= 1);
});

await check("redactText 不误伤短串与普通文本", async () => {
  const out = redactText("usage: hello world, normal text.", ["hunter2"]);
  assert.equal(out.count, 0);
  assert.equal(out.text, "usage: hello world, normal text.");
});

fs.rmSync(dir, { recursive: true, force: true });
console.log(`\n${passed} checks passed`);
