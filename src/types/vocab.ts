export interface VocabWord {
  id: string;
  word: string;
  definition: string;
  partOfSpeech?: string;
  source: 'api' | 'manual';
  createdAt: number;
  stats: {
    correctCount: number;
    incorrectCount: number;
  };
}
