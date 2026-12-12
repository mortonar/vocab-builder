import * as Crypto from 'expo-crypto';
import { formatUuidV4 } from '@vocab-builder/core';

export function generateId(): string {
  try {
    return Crypto.randomUUID();
  } catch {
    // crypto.randomUUID() is only available in secure contexts (https/localhost);
    // getRandomValues has no such restriction, so build a UUID v4 from it instead.
    return formatUuidV4(Crypto.getRandomBytes(16));
  }
}
