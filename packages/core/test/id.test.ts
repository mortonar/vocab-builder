import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { formatUuidV4, generateId } from '../src/id.ts';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('formatUuidV4', () => {
  it('sets the version and variant bits', () => {
    assert.equal(formatUuidV4(new Uint8Array(16).fill(0xff)), 'ffffffff-ffff-4fff-bfff-ffffffffffff');
    assert.equal(formatUuidV4(new Uint8Array(16)), '00000000-0000-4000-8000-000000000000');
  });

  it('does not modify the input bytes', () => {
    const bytes = new Uint8Array(16).fill(0xff);
    formatUuidV4(bytes);
    assert.ok(bytes.every((byte) => byte === 0xff));
  });

  it('rejects the wrong number of bytes', () => {
    assert.throws(() => formatUuidV4(new Uint8Array(8)), RangeError);
  });
});

describe('generateId', () => {
  it('returns unique v4 UUIDs', () => {
    const ids = new Set(Array.from({ length: 100 }, () => generateId()));
    assert.equal(ids.size, 100);
    for (const id of ids) assert.match(id, UUID_V4);
  });
});
