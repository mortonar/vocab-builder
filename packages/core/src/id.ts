/** Formats 16 random bytes as an RFC 4122 version-4 UUID string. */
export function formatUuidV4(randomBytes: Uint8Array): string {
  if (randomBytes.length !== 16) {
    throw new RangeError(`Expected 16 random bytes, got ${randomBytes.length}.`);
  }
  const bytes = Uint8Array.from(randomBytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * A random UUID from the Web Crypto API (Node 19+, browsers). `crypto.randomUUID` only
 * exists in secure contexts, so fall back to `getRandomValues`, which has no such limit.
 * React Native has no global `crypto`; the app supplies its own generator (expo-crypto).
 */
export function generateId(): string {
  const webCrypto = globalThis.crypto;
  if (typeof webCrypto?.randomUUID === 'function') {
    try {
      return webCrypto.randomUUID();
    } catch {
      // fall through
    }
  }
  if (typeof webCrypto?.getRandomValues === 'function') {
    return formatUuidV4(webCrypto.getRandomValues(new Uint8Array(16)));
  }
  throw new Error('No Web Crypto API available to generate an id.');
}
