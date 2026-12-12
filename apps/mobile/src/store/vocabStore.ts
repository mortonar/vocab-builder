import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  addWord as addWordToList,
  migrateVocabData,
  recordQuizResult as recordQuizResultInList,
  removeWord as removeWordFromList,
  restoreWord,
  updateWord as updateWordInList,
  VOCAB_DATA_VERSION,
  type AddWordInput,
  type VocabData,
  type VocabWord,
  type WordUpdates,
} from '@vocab-builder/core';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { generateId } from '@/utils/id';

// Lookups live in core; re-exported so screens keep importing them from the store.
export { findByWord, getWord } from '@vocab-builder/core';

interface VocabState {
  words: Record<string, VocabWord>;
  hasHydrated: boolean;
  lastDeleted: VocabWord | null;
  setHasHydrated: (value: boolean) => void;
  addWord: (input: AddWordInput) => { ok: true; id: string } | { ok: false; reason: 'duplicate' };
  removeWord: (id: string) => void;
  undoDelete: () => void;
  dismissDeleteUndo: () => void;
  updateWord: (id: string, updates: WordUpdates) => void;
  recordQuizResult: (id: string, wasCorrect: boolean) => void;
}

const seedWords: VocabWord[] = [
  {
    id: generateId(),
    word: 'ephemeral',
    definition: 'Lasting for a very short time.',
    partOfSpeech: 'adjective',
    source: 'manual',
    createdAt: Date.now(),
    stats: { correctCount: 0, incorrectCount: 0 },
  },
  {
    id: generateId(),
    word: 'ubiquitous',
    definition: 'Present, appearing, or found everywhere.',
    partOfSpeech: 'adjective',
    source: 'manual',
    createdAt: Date.now(),
    stats: { correctCount: 0, incorrectCount: 0 },
  },
];

export const useVocabStore = create<VocabState>()(
  persist(
    (set, get) => ({
      words: Object.fromEntries(seedWords.map((entry) => [entry.id, entry])),
      hasHydrated: false,
      lastDeleted: null,
      setHasHydrated: (value) => set({ hasHydrated: value }),

      addWord: (input) => {
        const result = addWordToList(get().words, input, { generateId });
        if (!result.ok) return { ok: false, reason: result.reason };
        set({ words: result.words });
        return { ok: true, id: result.entry.id };
      },

      removeWord: (id) => {
        const { words, removed } = removeWordFromList(get().words, id);
        if (removed) set({ words, lastDeleted: removed });
      },

      undoDelete: () => {
        const { words, lastDeleted } = get();
        if (lastDeleted) set({ words: restoreWord(words, lastDeleted), lastDeleted: null });
      },

      dismissDeleteUndo: () => set({ lastDeleted: null }),

      updateWord: (id, updates) => {
        const words = get().words;
        const next = updateWordInList(words, id, updates);
        if (next !== words) set({ words: next });
      },

      recordQuizResult: (id, wasCorrect) => {
        const words = get().words;
        const next = recordQuizResultInList(words, id, wasCorrect);
        if (next !== words) set({ words: next });
      },
    }),
    {
      name: 'vocab-builder/words',
      storage: createJSONStorage(() => AsyncStorage),
      // The persisted shape ({ state: { words }, version }) is core's shared VocabData
      // format, so app storage, CLI files and exports are interchangeable.
      version: VOCAB_DATA_VERSION,
      migrate: (persistedState, version) => migrateVocabData(persistedState, version),
      partialize: (state): VocabData => ({ words: state.words }),
      onRehydrateStorage: () => (state, error) => {
        if (error) {
          console.warn('Failed to load saved vocab list, starting fresh.', error);
        }
        state?.setHasHydrated(true);
      },
    },
  ),
);
