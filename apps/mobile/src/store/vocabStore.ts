import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { DictionaryMeaning, VocabWord } from '@vocab-builder/core';
import { generateId } from '@/utils/id';

interface AddWordInput {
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

interface VocabState {
  words: Record<string, VocabWord>;
  hasHydrated: boolean;
  lastDeleted: VocabWord | null;
  setHasHydrated: (value: boolean) => void;
  addWord: (input: AddWordInput) => { ok: true; id: string } | { ok: false; reason: 'duplicate' };
  removeWord: (id: string) => void;
  undoDelete: () => void;
  dismissDeleteUndo: () => void;
  updateWord: (id: string, updates: Partial<Pick<VocabWord, 'definition' | 'partOfSpeech' | 'note'>>) => void;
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

export function findByWord(words: Record<string, VocabWord>, word: string): VocabWord | undefined {
  const normalized = word.trim().toLowerCase();
  if (!normalized) return undefined;
  return Object.values(words).find((entry) => entry.word.trim().toLowerCase() === normalized);
}

/**
 * `words` is a plain object, so a bare `words[id]` falls through to Object.prototype
 * for ids like "constructor" or "toString" — those resolve to a truthy built-in value
 * instead of undefined, which crashes callers that only guard against falsy results.
 * `id` here can come straight from a URL/deep-link route param, so it must never be
 * trusted as a safe object key. Object.hasOwn restricts lookups to the dictionary's
 * own entries.
 */
export function getWord(words: Record<string, VocabWord>, id: string): VocabWord | undefined {
  return Object.hasOwn(words, id) ? words[id] : undefined;
}

export const useVocabStore = create<VocabState>()(
  persist(
    (set, get) => ({
      words: Object.fromEntries(seedWords.map((entry) => [entry.id, entry])),
      hasHydrated: false,
      lastDeleted: null,
      setHasHydrated: (value) => set({ hasHydrated: value }),

      addWord: ({
        word,
        definition,
        partOfSpeech,
        phonetic,
        example,
        synonyms,
        antonyms,
        meanings,
        preferredMeaningIndex,
        preferredDefinitionIndex,
        source,
      }) => {
        const normalized = word.trim().toLowerCase();
        if (findByWord(get().words, normalized)) {
          return { ok: false, reason: 'duplicate' };
        }
        const id = generateId();
        const entry: VocabWord = {
          id,
          word: normalized,
          definition: definition.trim(),
          partOfSpeech,
          phonetic,
          example,
          synonyms,
          antonyms,
          meanings,
          preferredMeaningIndex,
          preferredDefinitionIndex,
          source,
          createdAt: Date.now(),
          stats: { correctCount: 0, incorrectCount: 0 },
        };
        set((state) => ({ words: { ...state.words, [id]: entry } }));
        return { ok: true, id };
      },

      removeWord: (id) => {
        set((state) => {
          const removed = getWord(state.words, id);
          if (!removed) return state;
          const next = { ...state.words };
          delete next[id];
          return { words: next, lastDeleted: removed };
        });
      },

      undoDelete: () => {
        set((state) => {
          if (!state.lastDeleted) return state;
          return {
            words: { ...state.words, [state.lastDeleted.id]: state.lastDeleted },
            lastDeleted: null,
          };
        });
      },

      dismissDeleteUndo: () => set({ lastDeleted: null }),

      updateWord: (id, updates) => {
        set((state) => {
          const existing = getWord(state.words, id);
          if (!existing) return state;
          return { words: { ...state.words, [id]: { ...existing, ...updates } } };
        });
      },

      recordQuizResult: (id, wasCorrect) => {
        set((state) => {
          const existing = getWord(state.words, id);
          if (!existing) return state;
          const stats = {
            correctCount: existing.stats.correctCount + (wasCorrect ? 1 : 0),
            incorrectCount: existing.stats.incorrectCount + (wasCorrect ? 0 : 1),
          };
          return { words: { ...state.words, [id]: { ...existing, stats } } };
        });
      },
    }),
    {
      name: 'vocab-builder/words',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ words: state.words }),
      onRehydrateStorage: () => (state, error) => {
        if (error) {
          console.warn('Failed to load saved vocab list, starting fresh.', error);
        }
        state?.setHasHydrated(true);
      },
    },
  ),
);
