/** Longest selection treated as a word or short phrase; anything longer is a sentence, not a lookup. */
export const MAX_SELECTED_WORD_LENGTH = 50;

/**
 * Turns text highlighted in another app (Android's text-selection menu) into a word to look up.
 *
 * Selections are often sloppy — `"ephemeral,"`, `(ubiquitous)`, a trailing newline — so
 * surrounding punctuation and whitespace are stripped and curly apostrophes straightened,
 * while inner apostrophes, hyphens and spaces are kept for words like "o'clock",
 * "well-being" or "ad hoc". Returns null when nothing word-like is left or the selection is
 * too long to be a single word or short phrase.
 */
export function wordFromSelection(text: string | null | undefined): string | null {
  if (!text) return null;
  const cleaned = text
    .replace(/[\u2018\u2019\u02BC]/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  if (!cleaned || cleaned.length > MAX_SELECTED_WORD_LENGTH) return null;
  return cleaned;
}
