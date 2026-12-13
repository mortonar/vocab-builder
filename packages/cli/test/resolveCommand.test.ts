import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { resolveCommand } from '../src/resolveCommand.ts';

const names = ['add', 'edit', 'help', 'list', 'lookup', 'rm', 'show'];

describe('resolveCommand', () => {
  it('matches exact names and unique prefixes, case-insensitively', () => {
    assert.deepEqual(resolveCommand('list', names), { kind: 'match', name: 'list' });
    assert.deepEqual(resolveCommand('lo', names), { kind: 'match', name: 'lookup' });
    assert.deepEqual(resolveCommand('a', names), { kind: 'match', name: 'add' });
    assert.deepEqual(resolveCommand('SH', names), { kind: 'match', name: 'show' });
  });

  it('reports ambiguous prefixes with sorted candidates', () => {
    assert.deepEqual(resolveCommand('l', names), { kind: 'ambiguous', candidates: ['list', 'lookup'] });
  });

  it('prefers an exact name over longer names it prefixes', () => {
    assert.deepEqual(resolveCommand('rm', ['rm', 'rmdir']), { kind: 'match', name: 'rm' });
  });

  it('reports unknown input', () => {
    assert.deepEqual(resolveCommand('zz', names), { kind: 'unknown' });
    assert.deepEqual(resolveCommand('', names), { kind: 'unknown' });
    assert.deepEqual(resolveCommand('lists', names), { kind: 'unknown' });
  });
});
