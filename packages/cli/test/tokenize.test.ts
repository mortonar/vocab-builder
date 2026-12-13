import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { quoteForPrompt, splitLine, tokenizeLine } from '../src/tokenize.ts';

describe('tokenizeLine', () => {
  it('splits on whitespace and tracks the token being typed', () => {
    assert.deepEqual(tokenizeLine('show eph'), { tokens: ['show'], current: 'eph', currentStart: 5 });
    assert.deepEqual(tokenizeLine('show  '), { tokens: ['show'], current: '', currentStart: 6 });
    assert.deepEqual(tokenizeLine(''), { tokens: [], current: '', currentStart: 0 });
  });

  it('handles quotes and escapes', () => {
    assert.deepEqual(tokenizeLine('add zorp -d "a made up word" -p'), {
      tokens: ['add', 'zorp', '-d', 'a made up word'],
      current: '-p',
      currentStart: 29,
    });
    assert.deepEqual(tokenizeLine("edit apt -n 'two words' ").tokens, ['edit', 'apt', '-n', 'two words']);
    assert.deepEqual(tokenizeLine('show ad\\ ho').current, 'ad ho');
    assert.deepEqual(tokenizeLine('show "ad ho').current, 'ad ho');
  });
});

describe('splitLine', () => {
  it('returns every token, keeping an explicitly empty quoted one', () => {
    assert.deepEqual(splitLine('  add  strife  '), ['add', 'strife']);
    assert.deepEqual(splitLine('edit apt -n ""'), ['edit', 'apt', '-n', '']);
  });
});

describe('quoteForPrompt', () => {
  it('quotes only when needed', () => {
    assert.equal(quoteForPrompt('strife'), 'strife');
    assert.equal(quoteForPrompt('ad hoc'), '"ad hoc"');
    assert.equal(quoteForPrompt('say "hi"'), '"say \\"hi\\""');
  });
});
