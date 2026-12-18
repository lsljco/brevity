import pako from 'pako'

const prefix = 'brevity-deflate-v1:'
const last = new WeakMap()

// The server, version checks and callers always see the original JSON string.
// Cache just one decoded snapshot per storage instance, invalidated by raw value.
export function readCachedRecord(storage, key) {
  const raw = storage?.getItem?.(key)
  if (key !== 'plaid_actuals_cache') return raw
  if (!raw?.startsWith(prefix)) {
    if (storage) last.delete(storage)
    return raw
  }
  const prior = last.get(storage)
  if (prior?.raw === raw) return prior.value
  const bytes = Uint8Array.from(atob(raw.slice(prefix.length)), c => c.charCodeAt(0))
  const value = new TextDecoder('utf-8', { fatal:true, ignoreBOM:true }).decode(pako.inflate(bytes))
  last.set(storage, { raw, value })
  return value
}

export function compactBankCache(value) {
  if (value.length < 65536) return value
  const bytes = pako.deflate(new TextEncoder().encode(value), { level:1 })
  let binary = ''
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
  }
  const packed = prefix + btoa(binary)
  if (packed.length >= value.length) return value
  // Fail closed even for malformed input containing unpaired surrogate code units.
  if (readCachedRecord({ getItem:()=>packed }, 'plaid_actuals_cache') !== value) {
    throw new Error('Bank cache verification failed. The original was kept.')
  }
  return packed
}
