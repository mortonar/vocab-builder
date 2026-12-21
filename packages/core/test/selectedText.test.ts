import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { MAX_SELECTED_WORD_LENGTH, wordFromSelection } from '../src/selectedText.ts';

describe('wordFromSelection', () => {
  it('returns a plain word unchanged', () => {
    assert.equal(wordFromSelection('ephemeral'), 'ephemeral');
  });

  it('strips surrounding whitespace and punctuation', () => {
    assert.equal(wordFromSelection('  "ephemeral,"\n'), 'ephemeral');
    assert.equal(wordFromSelection('(ubiquitous).'), 'ubiquitous');
    assert.equal(wordFromSelection('—serendipity…'), 'serendipity');
  });

  it('keeps inner apostrophes, hyphens and spaces', () => {
    assert.equal(wordFromSelection("o'clock"), "o'clock");
    assert.equal(wordFromSelection('well-being'), 'well-being');
    assert.equal(wordFromSelection('ad hoc'), 'ad hoc');
  });

  it('straightens curly apostrophes and collapses whitespace', () => {
    assert.equal(wordFromSelection('o\u2019clock'), "o'clock");
    assert.equal(wordFromSelection('ad \n  hoc'), 'ad hoc');
  });

  it('keeps accented letters', () => {
    assert.equal(wordFromSelection('café.'), 'café');
  });

  it('returns null for empty or punctuation-only selections', () => {
    assert.equal(wordFromSelection(undefined), null);
    assert.equal(wordFromSelection(null), null);
    assert.equal(wordFromSelection(''), null);
    assert.equal(wordFromSelection('  ...!? '), null);
  });

  it('returns null for selections too long to be a word or short phrase', () => {
    assert.equal(wordFromSelection('a'.repeat(MAX_SELECTED_WORD_LENGTH)), 'a'.repeat(MAX_SELECTED_WORD_LENGTH));
    assert.equal(wordFromSelection('a'.repeat(MAX_SELECTED_WORD_LENGTH + 1)), null);
  });
});
