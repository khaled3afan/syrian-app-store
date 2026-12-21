const TOKEN_KEY = 'syrian-app-store-download-token'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
let fallbackToken = null

export function getDownloadClientToken(storage, cryptoImpl = globalThis.crypto) {
  try {
    storage ??= globalThis.localStorage
    const saved = storage?.getItem(TOKEN_KEY)
    if (UUID.test(saved || '')) return saved
  } catch { storage = null }
  if (!fallbackToken) {
    try { fallbackToken = cryptoImpl.randomUUID() } catch { return null }
  }
  try { storage?.setItem(TOKEN_KEY, fallbackToken) } catch { /* use session fallback */ }
  return fallbackToken
}

export async function sha256ApkBlob(blob, cryptoImpl = globalThis.crypto) {
  if (!blob || blob.size <= 4 || blob.size > 200 * 1024 * 1024) throw new Error('Invalid APK size')
  const header = new Uint8Array(await blob.slice(0, 4).arrayBuffer())
  if (header[0] !== 0x50 || header[1] !== 0x4b || header[2] !== 3 || header[3] !== 4) throw new Error('Invalid ZIP header')
  const digest = await cryptoImpl.subtle.digest('SHA-256', await blob.arrayBuffer())
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
}
