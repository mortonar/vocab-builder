import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';

import { PlayAudioButton } from '@/components/PlayAudioButton';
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
      phonetic: result.phonetic,
      audioUrl: result.audioUrl,
      example: result.example,
      synonyms: result.synonyms.length > 0 ? result.synonyms : undefined,
      antonyms: result.antonyms.length > 0 ? result.antonyms : undefined,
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
          <View style={styles.wordRow}>
            <Text style={[styles.resultWord, { color: theme.text }]}>{result.word}</Text>
            {result.phonetic ? (
              <Text style={[styles.phoneticText, { color: theme.textSecondary }]}>{result.phonetic}</Text>
            ) : null}
            {result.audioUrl ? <PlayAudioButton audioUrl={result.audioUrl} /> : null}
          </View>
          {result.partOfSpeech ? (
            <Text style={[styles.resultPartOfSpeech, { color: theme.textSecondary }]}>{result.partOfSpeech}</Text>
          ) : null}
          <Text style={[styles.resultDefinition, { color: theme.text }]}>{result.definition}</Text>
          {result.example ? (
            <Text style={[styles.exampleText, { color: theme.textSecondary }]}>“{result.example}”</Text>
          ) : null}
          {result.synonyms.length > 0 ? (
            <Text style={[styles.synonymsText, { color: theme.textSecondary }]}>
              Synonyms: {result.synonyms.join(', ')}
            </Text>
          ) : null}

          {result.meanings.map((meaning, meaningIndex) => {
            const extraDefinitions = meaning.definitions.filter(
              (_, defIndex) => !(meaningIndex === 0 && defIndex === 0),
            );
            if (extraDefinitions.length === 0) return null;
            return (
              <View key={`${meaning.partOfSpeech}-${meaningIndex}`} style={styles.extraMeaningBlock}>
                <Text style={[styles.resultPartOfSpeech, { color: theme.textSecondary }]}>{meaning.partOfSpeech}</Text>
                {extraDefinitions.map((def, defIndex) => (
                  <View key={defIndex} style={styles.extraDefinition}>
                    <Text style={[styles.resultDefinition, { color: theme.text }]}>{def.definition}</Text>
                    {def.example ? (
                      <Text style={[styles.exampleText, { color: theme.textSecondary }]}>“{def.example}”</Text>
                    ) : null}
                    {def.synonyms.length > 0 ? (
                      <Text style={[styles.synonymsText, { color: theme.textSecondary }]}>
                        Synonyms: {def.synonyms.join(', ')}
                      </Text>
                    ) : null}
                  </View>
                ))}
              </View>
            );
          })}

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
  wordRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  resultWord: { fontSize: 22, fontWeight: '700' },
  phoneticText: { fontSize: 15 },
  resultPartOfSpeech: { fontSize: 14, fontStyle: 'italic' },
  resultDefinition: { fontSize: 16, lineHeight: 22 },
  exampleText: { fontSize: 14, fontStyle: 'italic' },
  synonymsText: { fontSize: 13 },
  extraMeaningBlock: { marginTop: Spacing.two, gap: Spacing.one },
  extraDefinition: { gap: 2 },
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
