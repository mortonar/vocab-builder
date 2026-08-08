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
  source: 'api' | 'manual';
  createdAt: number;
  stats: {
    correctCount: number;
    incorrectCount: number;
  };
}
