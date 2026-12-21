import type { DictionaryMeaning, VocabWord } from './types.ts';

/** The user's word list, keyed by word id. */
export type WordMap = Record<string, VocabWord>;

export interface AddWordInput {
  word: string;
  definition: string;
  partOfSpeech?: string;
  phonetic?: string;
  example?: string;
  synonyms?: string[];
  antonyms?: string[];
  meanings?: DictionaryMeaning[];
  preferredMeaningIndex?: number;
  preferredDefinitionIndex?: number;
  source: VocabWord['source'];
}

export type WordUpdates = Partial<Pick<VocabWord, 'definition' | 'partOfSpeech' | 'note'>>;

export type AddWordResult =
  | { ok: true; words: WordMap; entry: VocabWord }
  | { ok: false; reason: 'duplicate'; existing: VocabWord };

/** Words are stored trimmed and lowercased; lookups compare the same way. */
export function normalizeWord(word: string): string {
  return word.trim().toLowerCase();
}

/**
 * `words` is a plain object, so a bare `words[id]` falls through to Object.prototype
 * for ids like "constructor" or "toString" — those resolve to a truthy built-in value
 * instead of undefined, which crashes callers that only guard against falsy results.
 * Ids can come from a URL/deep-link route param or a command-line argument, so they
 * must never be trusted as safe object keys. Object.hasOwn restricts lookups to the
 * map's own entries.
 */
export function getWord(words: WordMap, id: string): VocabWord | undefined {
  return Object.hasOwn(words, id) ? words[id] : undefined;
}

export function findByWord(words: WordMap, word: string): VocabWord | undefined {
  const normalized = normalizeWord(word);
  if (!normalized) return undefined;
  return Object.values(words).find((entry) => normalizeWord(entry.word) === normalized);
}

/** Copies `words` with `entry` set under its own id (defined as an own property even for keys like "__proto__"). */
function withEntry(words: WordMap, entry: VocabWord): WordMap {
  const next: WordMap = { ...words };
  Object.defineProperty(next, entry.id, { value: entry, enumerable: true, writable: true, configurable: true });
  return next;
}

/**
 * Adds a word unless one with the same normalized spelling exists. Ids and timestamps
 * are injected so callers (and tests) control them.
 */
export function addWord(
  words: WordMap,
  input: AddWordInput,
  deps: { generateId: () => string; now?: () => number },
): AddWordResult {
  const normalized = normalizeWord(input.word);
  const existing = findByWord(words, normalized);
  if (existing) return { ok: false, reason: 'duplicate', existing };

  const entry: VocabWord = {
    id: deps.generateId(),
    word: normalized,
    definition: input.definition.trim(),
    partOfSpeech: input.partOfSpeech,
    phonetic: input.phonetic,
    example: input.example,
    synonyms: input.synonyms,
    antonyms: input.antonyms,
    meanings: input.meanings,
    preferredMeaningIndex: input.preferredMeaningIndex,
    preferredDefinitionIndex: input.preferredDefinitionIndex,
    source: input.source,
    createdAt: (deps.now ?? Date.now)(),
    stats: { correctCount: 0, incorrectCount: 0 },
  };
  return { ok: true, words: withEntry(words, entry), entry };
}

/** Removes a word by id. Returns the same map (and no `removed`) if the id isn't present. */
export function removeWord(words: WordMap, id: string): { words: WordMap; removed?: VocabWord } {
  const removed = getWord(words, id);
  if (!removed) return { words };
  const next: WordMap = { ...words };
  delete next[id];
  return { words: next, removed };
}

/** Puts a previously removed entry back (undo), keeping its id, stats and createdAt. */
export function restoreWord(words: WordMap, entry: VocabWord): WordMap {
  return withEntry(words, entry);
}

/** Applies edits to an existing word. Returns the same map if the id isn't present. */
export function updateWord(words: WordMap, id: string, updates: WordUpdates): WordMap {
  const existing = getWord(words, id);
  if (!existing) return words;
  return withEntry(words, { ...existing, ...updates });
}

/** Counts a quiz answer for a word. Returns the same map if the id isn't present. */
export function recordQuizResult(words: WordMap, id: string, wasCorrect: boolean): WordMap {
  const existing = getWord(words, id);
  if (!existing) return words;
  const stats = {
    correctCount: existing.stats.correctCount + (wasCorrect ? 1 : 0),
    incorrectCount: existing.stats.incorrectCount + (wasCorrect ? 0 : 1),
  };
  return withEntry(words, { ...existing, stats });
}

/** A successful dictionary lookup, as returned by `lookupWord`. */
export interface FoundLookup {
  word: string;
  phonetic?: string;
  meanings: DictionaryMeaning[];
}

/**
 * The entry to save for a dictionary result, keeping all meanings and marking which
 * definition the user picked (`meaningIndex`/`definitionIndex`). Returns null for an
 * index that doesn't exist.
 */
export function addInputFromLookup(result: FoundLookup, meaningIndex = 0, definitionIndex = 0): AddWordInput | null {
  const meaning = result.meanings[meaningIndex];
  const definition = meaning?.definitions[definitionIndex];
  if (!meaning || !definition) return null;
  return {
    word: result.word,
    definition: definition.definition,
    partOfSpeech: meaning.partOfSpeech,
    phonetic: result.phonetic,
    example: definition.example,
    synonyms: definition.synonyms.length > 0 ? definition.synonyms : undefined,
    antonyms: definition.antonyms.length > 0 ? definition.antonyms : undefined,
    meanings: result.meanings,
    preferredMeaningIndex: meaningIndex,
    preferredDefinitionIndex: definitionIndex,
    source: 'api',
  };
}

export interface MergeResult {
  words: WordMap;
  /** Entries added, as stored (an entry gets a fresh id only if its id was taken). */
  added: VocabWord[];
  /** Incoming entries whose word was already in the list (or repeated in the import). */
  skipped: VocabWord[];
}

/**
 * Adds `incoming` entries (e.g. from an export file) to `words`, keeping their stats,
 * notes and dates. A word already in the list (by normalized spelling) is skipped, never
 * overwritten. An entry whose id is already used by a different word gets a new id.
 */
export function mergeWords(words: WordMap, incoming: readonly VocabWord[], deps: { generateId: () => string }): MergeResult {
  let next = words;
  const added: VocabWord[] = [];
  const skipped: VocabWord[] = [];
  for (const entry of incoming) {
    const word = normalizeWord(entry.word);
    if (!word || findByWord(next, word)) {
      skipped.push(entry);
      continue;
    }
    let id = entry.id;
    while (!id || getWord(next, id)) id = deps.generateId();
    const stored: VocabWord = { ...entry, id, word };
    next = withEntry(next, stored);
    added.push(stored);
  }
  return { words: next, added, skipped };
}
