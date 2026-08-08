import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';

import { TypeaheadInput } from '@/components/TypeaheadInput';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { lookupWord, type LookupResult } from '@/services/dictionaryApi';
import { preloadWordList } from '@/services/wordSuggestions';
import { useVocabStore } from '@/store/vocabStore';

type Phase = 'idle' | 'loading' | 'result';

export function DictionaryScreen() {
  const theme = useTheme();
  const router = useRouter();
  const addWord = useVocabStore((state) => state.addWord);

  const [query, setQuery] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const [result, setResult] = useState<LookupResult | null>(null);
  const [manualDefinition, setManualDefinition] = useState('');
  const [addedId, setAddedId] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState(false);
  const latestRequestId = useRef(0);

  useEffect(() => {
    preloadWordList();
  }, []);

  async function handleLookup(word?: string) {
    const trimmed = (word ?? query).trim();
    if (!trimmed) return;
    setQuery(trimmed);
    setPhase('loading');
    setAddedId(null);
    setDuplicate(false);
    setManualDefinition('');
    const requestId = ++latestRequestId.current;
    const lookupResult = await lookupWord(trimmed);
    // If a newer lookup started while this one was in flight, its response
    // arriving out of order shouldn't clobber the newer request's result.
    if (latestRequestId.current !== requestId) return;
    setResult(lookupResult);
    setPhase('result');
  }

  function handleQuickAdd() {
    if (!result || result.status !== 'found') return;
    const outcome = addWord({
      word: result.word,
      definition: result.definition,
      partOfSpeech: result.partOfSpeech,
      source: 'api',
    });
    if (outcome.ok) {
      setAddedId(outcome.id);
    } else {
      setDuplicate(true);
    }
  }

  function handleManualAdd() {
    const trimmed = manualDefinition.trim();
    if (!trimmed) return;
    const outcome = addWord({
      word: query.trim(),
      definition: trimmed,
      source: 'manual',
    });
    if (outcome.ok) {
      setAddedId(outcome.id);
    } else {
      setDuplicate(true);
    }
  }

  return (
    <ScrollView style={[styles.container, { backgroundColor: theme.background }]} keyboardShouldPersistTaps="handled">
      <View style={styles.searchRow}>
        <View style={styles.typeaheadWrap}>
          <TypeaheadInput
            value={query}
            onChangeText={(text) => {
              setQuery(text);
              setPhase('idle');
              setResult(null);
            }}
            onSelectSuggestion={(word) => handleLookup(word)}
            onSubmitEditing={() => handleLookup()}
            placeholder="Look up a word"
          />
        </View>
        <Pressable
          onPress={() => handleLookup()}
          style={[styles.lookupButton, { backgroundColor: theme.backgroundElement }]}
        >
          <Text style={[styles.lookupButtonText, { color: theme.text }]}>Look up</Text>
        </Pressable>
      </View>

      {phase === 'loading' ? <ActivityIndicator style={styles.spinner} color={theme.text} /> : null}

      {phase === 'result' && result?.status === 'found' ? (
        <View style={[styles.resultCard, { backgroundColor: theme.backgroundElement }]}>
          <Text style={[styles.resultWord, { color: theme.text }]}>{result.word}</Text>
          {result.partOfSpeech ? (
            <Text style={[styles.resultPartOfSpeech, { color: theme.textSecondary }]}>{result.partOfSpeech}</Text>
          ) : null}
          <Text style={[styles.resultDefinition, { color: theme.text }]}>{result.definition}</Text>

          {addedId ? (
            <Text style={[styles.successText, { color: theme.text }]}>Added to your word list.</Text>
          ) : duplicate ? (
            <Text style={[styles.successText, { color: theme.textSecondary }]}>Already in your word list.</Text>
          ) : (
            <Pressable onPress={handleQuickAdd} style={[styles.addButton, { backgroundColor: theme.backgroundSelected }]}>
              <Text style={[styles.addButtonText, { color: theme.text }]}>+ Add to my words</Text>
            </Pressable>
          )}
        </View>
      ) : null}

      {phase === 'result' && (result?.status === 'not_found' || result?.status === 'error') ? (
        <View style={[styles.resultCard, { backgroundColor: theme.backgroundElement }]}>
          <Text style={[styles.notFoundText, { color: theme.text }]}>
            {result.status === 'not_found'
              ? `No dictionary definition found for "${query.trim()}".`
              : result.message}
          </Text>

          {addedId ? (
            <Text style={[styles.successText, { color: theme.text }]}>Added to your word list.</Text>
          ) : duplicate ? (
            <Text style={[styles.successText, { color: theme.textSecondary }]}>Already in your word list.</Text>
          ) : (
            <View style={styles.manualBlock}>
              <Text style={[styles.manualLabel, { color: theme.textSecondary }]}>Enter a definition yourself:</Text>
              <TextInput
                value={manualDefinition}
                onChangeText={setManualDefinition}
                placeholder="Your definition"
                placeholderTextColor={theme.textSecondary}
                multiline
                style={[styles.manualInput, { color: theme.text, backgroundColor: theme.backgroundSelected }]}
              />
              <Pressable
                onPress={handleManualAdd}
                style={[styles.addButton, { backgroundColor: theme.backgroundSelected }]}
              >
                <Text style={[styles.addButtonText, { color: theme.text }]}>+ Add with this definition</Text>
              </Pressable>
            </View>
          )}
        </View>
      ) : null}

      {addedId ? (
        <Pressable onPress={() => router.push(`/word/${addedId}`)} style={styles.viewWordLink}>
          <Text style={[styles.viewWordLinkText, { color: theme.textSecondary }]}>View word details →</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: Spacing.three },
  searchRow: { flexDirection: 'row', gap: Spacing.two },
  typeaheadWrap: { flex: 1 },
  lookupButton: { borderRadius: 10, paddingHorizontal: Spacing.three, justifyContent: 'center' },
  lookupButtonText: { fontSize: 16, fontWeight: '600' },
  spinner: { marginTop: Spacing.four },
  resultCard: { borderRadius: 12, padding: Spacing.three, marginTop: Spacing.three, gap: Spacing.two },
  resultWord: { fontSize: 22, fontWeight: '700' },
  resultPartOfSpeech: { fontSize: 14, fontStyle: 'italic' },
  resultDefinition: { fontSize: 16, lineHeight: 22 },
  notFoundText: { fontSize: 15 },
  successText: { fontSize: 15, fontWeight: '600', marginTop: Spacing.two },
  addButton: { borderRadius: 10, paddingVertical: Spacing.two, alignItems: 'center', marginTop: Spacing.two },
  addButtonText: { fontSize: 15, fontWeight: '600' },
  manualBlock: { marginTop: Spacing.two, gap: Spacing.two },
  manualLabel: { fontSize: 14 },
  manualInput: { borderRadius: 10, padding: Spacing.three, fontSize: 15, minHeight: 80 },
  viewWordLink: { marginTop: Spacing.three, alignItems: 'center' },
  viewWordLinkText: { fontSize: 14 },
});
