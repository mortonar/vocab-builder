import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';

import { ClearButton } from '@/components/ClearButton';
import { EmptyState } from '@/components/EmptyState';
import { WordListItem } from '@/components/WordListItem';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useVocabStore } from '@/store/vocabStore';

export function VocabListScreen() {
  const theme = useTheme();
  const router = useRouter();
  const words = useVocabStore((state) => state.words);
  const [query, setQuery] = useState('');

  const sortedWords = useMemo(
    () => Object.values(words).sort((a, b) => a.word.localeCompare(b.word)),
    [words],
  );

  const filteredWords = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return sortedWords;
    return sortedWords.filter((entry) => entry.word.includes(normalized));
  }, [sortedWords, query]);

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <View style={styles.searchWrap}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search your words"
            placeholderTextColor={theme.textSecondary}
            style={[styles.search, { color: theme.text, backgroundColor: theme.backgroundElement }]}
            autoCorrect={false}
            autoCapitalize="none"
          />
          {query.length > 0 ? <ClearButton onPress={() => setQuery('')} /> : null}
        </View>
        <Pressable
          onPress={() => router.push('/dictionary')}
          style={[styles.addButton, { backgroundColor: theme.backgroundElement }]}
        >
          <Text style={[styles.addButtonText, { color: theme.text }]}>+ Add</Text>
        </Pressable>
      </View>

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
          renderItem={({ item }) => (
            <WordListItem word={item} onPress={() => router.push(`/word/${item.id}`)} />
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: Spacing.three, paddingTop: Spacing.three },
  header: { flexDirection: 'row', gap: Spacing.two, marginBottom: Spacing.three },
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
  listContent: { paddingBottom: Spacing.four },
});
