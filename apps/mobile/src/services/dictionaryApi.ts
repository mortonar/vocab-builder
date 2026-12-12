import type { DictionaryMeaning } from '@/types/vocab';

export type LookupResult =
  | {
      status: 'found';
      word: string;
      partOfSpeech?: string;
      definition: string;
      example?: string;
      synonyms: string[];
      antonyms: string[];
      phonetic?: string;
      meanings: DictionaryMeaning[];
    }
  | { status: 'not_found' }
  | { status: 'error'; message: string };

interface ApiPronunciation {
  type: string;
  text?: string;
}

interface ApiSense {
  definition: string;
  examples?: string[];
  synonyms?: string[];
  antonyms?: string[];
}

interface ApiEntry {
  partOfSpeech: string;
  pronunciations?: ApiPronunciation[];
  senses?: ApiSense[];
}

interface ApiResponse {
  word: string;
  entries?: ApiEntry[];
}

const LOOKUP_TIMEOUT_MS = 7000;
const RETRY_DELAY_MS = 500;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchEntries(word: string): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), LOOKUP_TIMEOUT_MS);
  try {
    return await fetch(`https://freedictionaryapi.com/api/v1/entries/en/${encodeURIComponent(word)}`, {
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * This API is prone to transient network hiccups/timeouts, so one immediate retry
 * gives it a second chance before falling back to manual entry — without making the
 * user notice and resubmit themselves.
 */
async function fetchEntriesWithRetry(word: string): Promise<Response> {
  try {
    return await fetchEntries(word);
  } catch {
    await delay(RETRY_DELAY_MS);
    return fetchEntries(word);
  }
}

export async function lookupWord(word: string): Promise<LookupResult> {
  const trimmed = word.trim();
  if (!trimmed) {
    return { status: 'error', message: 'Enter a word to look up.' };
  }

  try {
    const response = await fetchEntriesWithRetry(trimmed.toLowerCase());

    if (!response.ok) {
      return { status: 'error', message: `Dictionary service returned an error (${response.status}).` };
    }

    const data = (await response.json()) as ApiResponse;

    // Unlike some dictionary APIs, an unknown word here is a 200 with an empty
    // `entries` array rather than a 404 — no separate not-found status to check.
    const meanings: DictionaryMeaning[] = (data.entries ?? [])
      .map((entry) => ({
        partOfSpeech: entry.partOfSpeech,
        definitions: (entry.senses ?? [])
          .filter((sense) => sense.definition)
          .map((sense) => ({
            definition: sense.definition,
            example: sense.examples?.[0],
            synonyms: sense.synonyms ?? [],
            antonyms: sense.antonyms ?? [],
          })),
      }))
      .filter((meaning) => meaning.definitions.length > 0);

    const firstMeaning = meanings[0];
    const firstDefinition = firstMeaning?.definitions[0];

    if (!firstMeaning || !firstDefinition) {
      return { status: 'not_found' };
    }

    const phonetic = (data.entries ?? []).flatMap((entry) => entry.pronunciations ?? []).find((p) => p.text)?.text;

    return {
      status: 'found',
      word: data.word,
      partOfSpeech: firstMeaning.partOfSpeech,
      definition: firstDefinition.definition,
      example: firstDefinition.example,
      synonyms: firstDefinition.synonyms,
      antonyms: firstDefinition.antonyms,
      phonetic: phonetic || undefined,
      meanings,
    };
  } catch {
    return { status: 'error', message: "Couldn't reach the dictionary service — enter a definition manually." };
  }
}
