import type { DictionaryMeaning, VocabWord } from './types.ts';
import type { WordMap } from './vocabOps.ts';

/**
 * Version of the persisted word-list format. Bump it when `VocabWord` changes shape,
 * and teach `migrateVocabData` how to upgrade the previous version.
 */
export const VOCAB_DATA_VERSION = 0;

/** What is persisted: the word list (other app state stays in memory). */
export interface VocabData {
  words: WordMap;
}

/**
 * On-disk/in-storage envelope. Matches what zustand's `persist` middleware writes to
 * AsyncStorage (`{ state, version }`), so app storage, CLI files and exports are one format.
 */
export interface PersistedVocab {
  state: VocabData;
  version: number;
}

/** Where a front end keeps its word list (AsyncStorage in the app, a JSON file in the CLI). */
export interface VocabStorage {
  /** Resolves to `null` when nothing has been saved yet. */
  load(): Promise<VocabData | null>;
  save(data: VocabData): Promise<void>;
}

export class VocabDataError extends Error {
  name = 'VocabDataError';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function optionalIndex(value: unknown): number | undefined {
  return Number.isInteger(value) && (value as number) >= 0 ? (value as number) : undefined;
}

function count(value: unknown): number {
  return Number.isInteger(value) && (value as number) >= 0 ? (value as number) : 0;
}

function stringList(value: unknown): string[] | undefined {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : undefined;
}

function meaningList(value: unknown): DictionaryMeaning[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.filter(isRecord).map((meaning) => ({
    partOfSpeech: optionalString(meaning.partOfSpeech) ?? '',
    definitions: (Array.isArray(meaning.definitions) ? meaning.definitions : [])
      .filter(isRecord)
      .filter((definition) => typeof definition.definition === 'string')
      .map((definition) => {
        const example = optionalString(definition.example);
        return {
          definition: definition.definition as string,
          ...(example !== undefined && { example }),
          synonyms: stringList(definition.synonyms) ?? [],
          antonyms: stringList(definition.antonyms) ?? [],
        };
      }),
  }));
}

/** Validates one stored entry, filling safe defaults. Returns null if it isn't usable. */
function sanitizeWord(value: unknown): VocabWord | null {
  if (!isRecord(value)) return null;
  const { id, word, definition } = value;
  if (typeof id !== 'string' || !id || typeof word !== 'string' || !word.trim() || typeof definition !== 'string') {
    return null;
  }
  const stats = isRecord(value.stats) ? value.stats : {};
  const entry: VocabWord = {
    id,
    word,
    definition,
    partOfSpeech: optionalString(value.partOfSpeech),
    phonetic: optionalString(value.phonetic),
    example: optionalString(value.example),
    synonyms: stringList(value.synonyms),
    antonyms: stringList(value.antonyms),
    note: optionalString(value.note),
    meanings: meaningList(value.meanings),
    preferredMeaningIndex: optionalIndex(value.preferredMeaningIndex),
    preferredDefinitionIndex: optionalIndex(value.preferredDefinitionIndex),
    source: value.source === 'api' ? 'api' : 'manual',
    createdAt: typeof value.createdAt === 'number' && Number.isFinite(value.createdAt) ? value.createdAt : 0,
    stats: { correctCount: count(stats.correctCount), incorrectCount: count(stats.incorrectCount) },
  };
  // Drop undefined optionals so re-serialized data stays as compact as what was stored.
  for (const key of Object.keys(entry) as (keyof VocabWord)[]) {
    if (entry[key] === undefined) delete entry[key];
  }
  return entry;
}

/**
 * Upgrades stored state from `fromVersion` to the current format and validates it.
 * Entries that aren't usable are dropped; the map is re-keyed by each entry's own id.
 * Usable as zustand persist's `migrate` option.
 */
export function migrateVocabData(state: unknown, fromVersion: number): VocabData {
  if (!Number.isInteger(fromVersion) || fromVersion < 0) {
    throw new VocabDataError(`Invalid word list version: ${String(fromVersion)}.`);
  }
  if (fromVersion > VOCAB_DATA_VERSION) {
    throw new VocabDataError(
      `This word list was saved by a newer version of Vocab Builder (format ${fromVersion}; this version reads up to ${VOCAB_DATA_VERSION}).`,
    );
  }
  // Future: `if (fromVersion < 1) state = upgradeV0toV1(state);` etc.
  if (!isRecord(state) || !isRecord(state.words)) {
    throw new VocabDataError('Word list data is missing its "words" map.');
  }
  const words: WordMap = {};
  for (const value of Object.values(state.words)) {
    const entry = sanitizeWord(value);
    if (entry) Object.defineProperty(words, entry.id, { value: entry, enumerable: true, writable: true, configurable: true });
  }
  return { words };
}

/** Serializes the word list in the shared `{ state, version }` envelope. */
export function serializeVocabData(data: VocabData, space?: number): string {
  const envelope: PersistedVocab = { state: { words: data.words }, version: VOCAB_DATA_VERSION };
  return JSON.stringify(envelope, null, space);
}

/** Parses, migrates and validates text produced by `serializeVocabData` or by the app's storage. */
export function parseVocabData(text: string): VocabData {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new VocabDataError('Word list file is not valid JSON.');
  }
  if (!isRecord(parsed) || !('state' in parsed)) {
    throw new VocabDataError('Not a Vocab Builder word list (expected { "state": …, "version": … }).');
  }
  const version = parsed.version ?? 0;
  return migrateVocabData(parsed.state, version as number);
}
