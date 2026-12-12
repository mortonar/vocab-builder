import * as Crypto from 'expo-crypto';

export function generateId(): string {
  try {
    return Crypto.randomUUID();
  } catch {
    // crypto.randomUUID() is only available in secure contexts (https/localhost);
    // getRandomValues has no such restriction, so build a UUID v4 from it instead.
    const bytes = Crypto.getRandomBytes(16);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
}
