import { type ComponentRef, useMemo, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';

import { ClearButton } from '@/components/ClearButton';
import { EmptyState } from '@/components/EmptyState';
import { WordListItem } from '@/components/WordListItem';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useVocabStore } from '@/store/vocabStore';
import { focusInput } from '@/utils/focusInput';
import type { VocabWord } from '@vocab-builder/core';

type SortMode = 'alpha' | 'newest' | 'practice';

const SORT_OPTIONS: { mode: SortMode; label: string }[] = [
  { mode: 'alpha', label: 'A–Z' },
  { mode: 'newest', label: 'Newest' },
  { mode: 'practice', label: 'Needs practice' },
];

// Lower means "needs more practice" — never-quizzed words rank ahead of any
// quizzed word, however poorly it did, since they haven't been reviewed at all.
function practiceScore(word: VocabWord): number {
  const { correctCount, incorrectCount } = word.stats;
  const total = correctCount + incorrectCount;
  return total === 0 ? -1 : correctCount / total;
}

export function VocabListScreen() {
  const theme = useTheme();
  const router = useRouter();
  const headerHeight = useHeaderHeight();
  const words = useVocabStore((state) => state.words);
  const [query, setQuery] = useState('');
  const searchRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [sortMode, setSortMode] = useState<SortMode>('alpha');

  const sortedWords = useMemo(() => {
    const all = Object.values(words);
    if (sortMode === 'newest') return all.sort((a, b) => b.createdAt - a.createdAt);
    if (sortMode === 'practice') return all.sort((a, b) => practiceScore(a) - practiceScore(b));
    return all.sort((a, b) => a.word.localeCompare(b.word));
  }, [words, sortMode]);

  const filteredWords = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return sortedWords;
    return sortedWords.filter((entry) => entry.word.includes(normalized));
  }, [sortedWords, query]);

  // Clearing means the user wants another search, so leave them ready to type it.
  function handleClear() {
    setQuery('');
    focusInput(searchRef.current);
  }

  return (
    <KeyboardAvoidingView
      behavior="padding"
      keyboardVerticalOffset={headerHeight}
      style={[styles.container, { backgroundColor: theme.background }]}
    >
      {sortedWords.length > 0 ? (
        <View style={styles.sortRow}>
          {SORT_OPTIONS.map((option) => (
            <Pressable
              key={option.mode}
              onPress={() => setSortMode(option.mode)}
              style={[
                styles.sortChip,
                { backgroundColor: sortMode === option.mode ? theme.backgroundSelected : theme.backgroundElement },
              ]}
            >
              <Text style={[styles.sortChipText, { color: theme.text }]}>{option.label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      <View style={styles.content}>
        {sortedWords.length === 0 ? (
          <EmptyState
            title="No words yet"
            message="Use the Dictionary tab to look up and add your first word."
          />
        ) : filteredWords.length === 0 ? (
          <EmptyState title="No matches" message={`Nothing matches "${query}".`} />
        ) : (
          <FlatList
            data={filteredWords}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => (
              <WordListItem word={item} onPress={() => router.push(`/word/${item.id}`)} />
            )}
          />
        )}
      </View>

      {/* Search sits at the bottom, within reach of the user's thumb. */}
      <View style={styles.bottomBar}>
        <View style={styles.searchWrap}>
          <TextInput
            ref={searchRef}
            value={query}
            onChangeText={setQuery}
            // Keep Android autofill out: it otherwise copies text between the app's fields.
            autoComplete="off"
            importantForAutofill="no"
            placeholder="Search your words"
            placeholderTextColor={theme.textSecondary}
            style={[styles.search, { color: theme.text, backgroundColor: theme.backgroundElement }]}
            autoCorrect={false}
            autoCapitalize="none"
          />
          {query.length > 0 ? <ClearButton onPress={handleClear} /> : null}
        </View>
        <Pressable
          onPress={() => router.push('/')}
          style={[styles.addButton, { backgroundColor: theme.backgroundElement }]}
        >
          <Text style={[styles.addButtonText, { color: theme.text }]}>+ Add</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: Spacing.three, paddingTop: Spacing.three },
  content: { flex: 1 },
  bottomBar: { flexDirection: 'row', gap: Spacing.two, paddingVertical: Spacing.two },
  searchWrap: { flex: 1, position: 'relative' },
  search: {
    borderRadius: 10,
    paddingLeft: Spacing.three,
    paddingRight: Spacing.three + 20,
    paddingVertical: Spacing.two,
    fontSize: 16,
  },
  addButton: { borderRadius: 10, paddingHorizontal: Spacing.three, justifyContent: 'center' },
  addButtonText: { fontSize: 16, fontWeight: '600' },
  sortRow: { flexDirection: 'row', gap: Spacing.two, marginBottom: Spacing.three },
  sortChip: { borderRadius: 8, paddingVertical: Spacing.one, paddingHorizontal: Spacing.two },
  sortChipText: { fontSize: 13, fontWeight: '600' },
  listContent: { paddingBottom: Spacing.four },
});
