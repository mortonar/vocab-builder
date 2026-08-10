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

export interface VocabWord {
  id: string;
  word: string;
  definition: string;
  partOfSpeech?: string;
  phonetic?: string;
  audioUrl?: string;
  example?: string;
  synonyms?: string[];
  antonyms?: string[];
  note?: string;
  /** All meanings/definitions returned by the dictionary at add-time, if any. */
  meanings?: DictionaryMeaning[];
  /** Index into `meanings` (and its `definitions`) of the preferred definition above. */
  preferredMeaningIndex?: number;
  preferredDefinitionIndex?: number;
  source: 'api' | 'manual';
  createdAt: number;
  stats: {
    correctCount: number;
    incorrectCount: number;
  };
}
