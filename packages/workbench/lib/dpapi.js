/**
 * Windows DPAPI 封装（CryptProtectData / CryptUnprotectData）。
 *
 * 为什么用它：密钥要能落盘但「顺手读文件」读不到明文。DPAPI 用当前 Windows
 * 用户的凭据加密，密文只有同一用户能解——文件本身是密文，光 cat 出来是
 * `01000000d08c9ddf…` 这种 blob。
 *
 * 局限（页面上也写了）：同一用户身份下能主动调 API 的进程理论上可以解开，
 * 所以这不是密码学意义上的隔离，只是把「直接读文件」这条路堵死。
 *
 * 走 koffi 做 FFI：实测加密 2ms、解密 <1ms、往返正确。
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

/** CRYPTPROTECT_UI_FORBIDDEN：任何情况下都不弹系统框。 */
const UI_FORBIDDEN = 0x1;

let cached = null;

function loadApi() {
  if (cached) return cached;
  if (process.platform !== 'win32') {
    throw new Error('密钥库目前只支持 Windows（依赖 Windows DPAPI 加密）');
  }

  let koffi;
  try {
    koffi = require('koffi');
  } catch (error) {
    throw new Error(`密钥库无法加载 koffi（DPAPI 依赖）：${error instanceof Error ? error.message : String(error)}`);
  }

  const crypt32 = koffi.load('crypt32.dll');
  const kernel32 = koffi.load('kernel32.dll');

  // struct 是 koffi 的全局注册表；插件热重载时可能已经定义过，重复定义会抛错。
  try {
    koffi.struct('DATA_BLOB', { cbData: 'uint32_t', pbData: 'uint8_t *' });
  } catch {
    /* 已注册，忽略 */
  }

  const CryptProtectData = crypt32.func(
    'bool __stdcall CryptProtectData(DATA_BLOB *pDataIn, const char16_t *szDataDescr, DATA_BLOB *pOptionalEntropy, void *pvReserved, void *pPromptStruct, uint32_t dwFlags, _Out_ DATA_BLOB *pDataOut)',
  );
  const CryptUnprotectData = crypt32.func(
    'bool __stdcall CryptUnprotectData(DATA_BLOB *pDataIn, _Out_ void **ppszDataDescr, DATA_BLOB *pOptionalEntropy, void *pvReserved, void *pPromptStruct, uint32_t dwFlags, _Out_ DATA_BLOB *pDataOut)',
  );
  const LocalFree = kernel32.func('void * __stdcall LocalFree(void *hMem)');

  cached = { koffi, CryptProtectData, CryptUnprotectData, LocalFree };
  return cached;
}

function takeBlob(api, blob) {
  const raw = api.koffi.decode(blob.pbData, 'uint8_t', blob.cbData);
  api.LocalFree(blob.pbData);
  return Buffer.from(raw);
}

/** 加密一段 UTF-8 文本，返回 DPAPI 密文（Buffer）。 */
export function protect(text) {
  const api = loadApi();
  const input = Buffer.from(String(text), 'utf8');
  const inBlob = { cbData: input.length, pbData: input };
  const out = {};
  if (!api.CryptProtectData(inBlob, null, null, null, null, UI_FORBIDDEN, out)) {
    throw new Error('DPAPI 加密失败（CryptProtectData 返回 false）');
  }
  return takeBlob(api, out);
}

/** 解开 protect() 产出的密文，返回 UTF-8 文本。 */
export function unprotect(cipher) {
  const api = loadApi();
  const input = Buffer.isBuffer(cipher) ? cipher : Buffer.from(cipher);
  if (input.length === 0) throw new Error('密文为空');
  const inBlob = { cbData: input.length, pbData: input };
  const out = {};
  if (!api.CryptUnprotectData(inBlob, null, null, null, null, UI_FORBIDDEN, out)) {
    throw new Error('DPAPI 解密失败：这段密文不是由当前 Windows 用户加密的');
  }
  return takeBlob(api, out).toString('utf8');
}

/** 只用来在启动时自检 DPAPI 是否可用，不碰任何真实密钥。 */
export function selfTest() {
  const probe = 'dsh-keys-selftest';
  return unprotect(protect(probe)) === probe;
}
