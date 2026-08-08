export interface DictionaryDefinition {
  definition: string;
  example?: string;
  synonyms: string[];
  antonyms: string[];
}

export interface DictionaryMeaning {
  partOfSpeech: string;
  definitions: DictionaryDefinition[];
}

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
      audioUrl?: string;
      meanings: DictionaryMeaning[];
    }
  | { status: 'not_found' }
  | { status: 'error'; message: string };

interface DictionaryApiDefinition {
  definition: string;
  example?: string;
  synonyms?: string[];
  antonyms?: string[];
}

interface DictionaryApiMeaning {
  partOfSpeech: string;
  definitions: DictionaryApiDefinition[];
}

interface DictionaryApiPhonetic {
  text?: string;
  audio?: string;
}

interface DictionaryApiEntry {
  word: string;
  phonetic?: string;
  phonetics?: DictionaryApiPhonetic[];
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
    const entry = entries[0];
    const meanings: DictionaryMeaning[] = (entry?.meanings ?? []).map((meaning) => ({
      partOfSpeech: meaning.partOfSpeech,
      definitions: meaning.definitions.map((def) => ({
        definition: def.definition,
        example: def.example,
        synonyms: def.synonyms ?? [],
        antonyms: def.antonyms ?? [],
      })),
    }));

    const firstMeaning = meanings[0];
    const firstDefinition = firstMeaning?.definitions[0];

    if (!entry || !firstDefinition) {
      return { status: 'not_found' };
    }

    const phonetic = entry.phonetic ?? entry.phonetics?.find((p) => p.text)?.text;
    const audioUrl = entry.phonetics?.find((p) => p.audio)?.audio;

    return {
      status: 'found',
      word: entry.word,
      partOfSpeech: firstMeaning?.partOfSpeech,
      definition: firstDefinition.definition,
      example: firstDefinition.example,
      synonyms: firstDefinition.synonyms,
      antonyms: firstDefinition.antonyms,
      phonetic: phonetic || undefined,
      audioUrl: audioUrl || undefined,
      meanings,
    };
  } catch {
    return { status: 'error', message: "Couldn't reach the dictionary service — enter a definition manually." };
  } finally {
    clearTimeout(timeout);
  }
}
