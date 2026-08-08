export type LookupResult =
  | { status: 'found'; word: string; partOfSpeech?: string; definition: string }
  | { status: 'not_found' }
  | { status: 'error'; message: string };

interface DictionaryApiDefinition {
  definition: string;
}

interface DictionaryApiMeaning {
  partOfSpeech: string;
  definitions: DictionaryApiDefinition[];
}

interface DictionaryApiEntry {
  word: string;
  meanings: DictionaryApiMeaning[];
}

const LOOKUP_TIMEOUT_MS = 7000;

export async function lookupWord(word: string): Promise<LookupResult> {
  const trimmed = word.trim();
  if (!trimmed) {
    return { status: 'error', message: 'Enter a word to look up.' };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), LOOKUP_TIMEOUT_MS);

  try {
    const response = await fetch(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(trimmed.toLowerCase())}`,
      { signal: controller.signal },
    );

    if (response.status === 404) {
      return { status: 'not_found' };
    }
    if (!response.ok) {
      return { status: 'error', message: `Dictionary service returned an error (${response.status}).` };
    }

    const entries = (await response.json()) as DictionaryApiEntry[];
    const firstMeaning = entries[0]?.meanings?.[0];
    const firstDefinition = firstMeaning?.definitions?.[0]?.definition;

    if (!firstDefinition) {
      return { status: 'not_found' };
    }

    return {
      status: 'found',
      word: entries[0].word,
      partOfSpeech: firstMeaning?.partOfSpeech,
      definition: firstDefinition,
    };
  } catch {
    return { status: 'error', message: "Couldn't reach the dictionary service — enter a definition manually." };
  } finally {
    clearTimeout(timeout);
  }
}
