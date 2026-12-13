import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { resolveDataPath } from '../src/paths.ts';

describe('resolveDataPath', () => {
  const home = '/home/u';
  it('uses --data, then $VOCAB_DATA, resolved against cwd', () => {
    assert.equal(resolveDataPath({ flag: 'w.json', env: { VOCAB_DATA: '/x.json' }, home, cwd: '/work' }), '/work/w.json');
    assert.equal(resolveDataPath({ env: { VOCAB_DATA: 'rel.json' }, home, cwd: '/work' }), '/work/rel.json');
  });

  it('falls back to XDG_DATA_HOME, then ~/.local/share', () => {
    assert.equal(resolveDataPath({ env: { XDG_DATA_HOME: '/xdg' }, home }), '/xdg/vocab-builder/words.json');
    assert.equal(resolveDataPath({ env: {}, home }), '/home/u/.local/share/vocab-builder/words.json');
  });

  it('ignores a relative XDG_DATA_HOME, as the XDG spec requires', () => {
    assert.equal(resolveDataPath({ env: { XDG_DATA_HOME: 'relative' }, home }), '/home/u/.local/share/vocab-builder/words.json');
  });
});
