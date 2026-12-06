import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';

import { SpeakButton } from '@/components/SpeakButton';
import { TypeaheadInput } from '@/components/TypeaheadInput';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { lookupWord, type LookupResult } from '@/services/dictionaryApi';
import { preloadWordList } from '@/services/wordSuggestions';
import { findByWord, useVocabStore } from '@/store/vocabStore';

type Phase = 'idle' | 'loading' | 'result';

const DEFAULT_PREFERRED_KEY = '0-0';

export function DictionaryScreen() {
  const theme = useTheme();
  const router = useRouter();
  const headerHeight = useHeaderHeight();
  const addWord = useVocabStore((state) => state.addWord);

  const [query, setQuery] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const [result, setResult] = useState<LookupResult | null>(null);
  const [manualDefinition, setManualDefinition] = useState('');
  const [addedId, setAddedId] = useState<string | null>(null);
  const [preferredKey, setPreferredKey] = useState(DEFAULT_PREFERRED_KEY);
  const latestRequestId = useRef(0);

  useEffect(() => {
    preloadWordList();
  }, []);

  async function handleLookup(word?: string) {
    const trimmed = (word ?? query).trim();
    if (!trimmed) return;
    // Closes the keyboard and, with it, the suggestion list (e.g. after tapping Look up).
    Keyboard.dismiss();
    setQuery(trimmed);
    setPhase('loading');
    setAddedId(null);
    setManualDefinition('');
    setPreferredKey(DEFAULT_PREFERRED_KEY);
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
    const [meaningIndex, definitionIndex] = preferredKey.split('-').map(Number);
    const meaning = result.meanings[meaningIndex];
    const definition = meaning?.definitions[definitionIndex];
    if (!meaning || !definition) return;

    const outcome = addWord({
      word: result.word,
      definition: definition.definition,
      partOfSpeech: meaning.partOfSpeech,
      phonetic: result.phonetic,
      example: definition.example,
      synonyms: definition.synonyms.length > 0 ? definition.synonyms : undefined,
      antonyms: definition.antonyms.length > 0 ? definition.antonyms : undefined,
      meanings: result.meanings,
      preferredMeaningIndex: meaningIndex,
      preferredDefinitionIndex: definitionIndex,
      source: 'api',
    });
    // A failed add means the word is already saved; the existing-entry notice covers that.
    if (outcome.ok) setAddedId(outcome.id);
  }

  function handleManualAdd() {
    const trimmed = manualDefinition.trim();
    if (!trimmed) return;
    const outcome = addWord({
      word: query.trim(),
      definition: trimmed,
      source: 'manual',
    });
    // A failed add means the word is already saved; the existing-entry notice covers that.
    if (outcome.ok) setAddedId(outcome.id);
  }

  // The word that "Add" would save: the dictionary's headword when found, otherwise what was typed.
  const wordToAdd = phase !== 'result' || !result ? null : result.status === 'found' ? result.word : query.trim();
  const existingEntry = useVocabStore((state) => (wordToAdd ? findByWord(state.words, wordToAdd) : undefined));
  // Once this screen adds the word, it is "existing" too, but the success message should win.
  const alreadySaved = !addedId && existingEntry !== undefined;
  const linkedWordId = addedId ?? existingEntry?.id ?? null;

  const definitionCount =
    result?.status === 'found' ? result.meanings.reduce((sum, meaning) => sum + meaning.definitions.length, 0) : 0;

  return (
    <KeyboardAvoidingView
      behavior="padding"
      keyboardVerticalOffset={headerHeight}
      style={[styles.container, { backgroundColor: theme.background }]}
    >
      <ScrollView
        style={styles.results}
        contentContainerStyle={styles.resultsContent}
        keyboardShouldPersistTaps="handled"
      >
        {phase === 'loading' ? <ActivityIndicator style={styles.spinner} color={theme.text} /> : null}

        {phase === 'result' && result?.status === 'found' ? (
          <View style={[styles.resultCard, { backgroundColor: theme.backgroundElement }]}>
            <View style={styles.wordRow}>
              <Text style={[styles.resultWord, { color: theme.text }]}>{result.word}</Text>
              {result.phonetic ? (
                <Text style={[styles.phoneticText, { color: theme.textSecondary }]}>{result.phonetic}</Text>
              ) : null}
              <SpeakButton word={result.word} />
            </View>

            {definitionCount > 1 ? (
              <Text style={[styles.chooseHint, { color: theme.textSecondary }]}>
                Choose which definition to save:
              </Text>
            ) : null}

            {result.meanings.map((meaning, meaningIndex) => (
              <View key={`${meaning.partOfSpeech}-${meaningIndex}`} style={styles.meaningBlock}>
                <Text style={[styles.resultPartOfSpeech, { color: theme.textSecondary }]}>{meaning.partOfSpeech}</Text>
                {meaning.definitions.map((definition, definitionIndex) => {
                  const key = `${meaningIndex}-${definitionIndex}`;
                  const selected = key === preferredKey;
                  return (
                    <Pressable
                      key={key}
                      onPress={() => setPreferredKey(key)}
                      style={[
                        styles.definitionOption,
                        { backgroundColor: selected ? theme.backgroundSelected : 'transparent' },
                      ]}
                    >
                      {definitionCount > 1 ? (
                        <Text style={[styles.radioIndicator, { color: theme.textSecondary }]}>
                          {selected ? '●' : '○'}
                        </Text>
                      ) : null}
                      <View style={styles.definitionTextBlock}>
                        <Text style={[styles.resultDefinition, { color: theme.text }]}>{definition.definition}</Text>
                        {definition.example ? (
                          <Text style={[styles.exampleText, { color: theme.textSecondary }]}>
                            “{definition.example}”
                          </Text>
                        ) : null}
                        {definition.synonyms.length > 0 ? (
                          <Text style={[styles.synonymsText, { color: theme.textSecondary }]}>
                            Synonyms: {definition.synonyms.join(', ')}
                          </Text>
                        ) : null}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ))}

            {addedId ? (
              <Text style={[styles.successText, { color: theme.text }]}>Added to your word list.</Text>
            ) : alreadySaved ? (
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
            ) : alreadySaved ? (
              <Text style={[styles.successText, { color: theme.textSecondary }]}>Already in your word list.</Text>
            ) : (
              <View style={styles.manualBlock}>
                <Text style={[styles.manualLabel, { color: theme.textSecondary }]}>Enter a definition yourself:</Text>
                <TextInput
                  value={manualDefinition}
                  onChangeText={setManualDefinition}
                  // Keep Android autofill out: it otherwise copies text between the app's fields.
                  autoComplete="off"
                  importantForAutofill="no"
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

        {linkedWordId ? (
          <Pressable onPress={() => router.push(`/word/${linkedWordId}`)} style={styles.viewWordLink}>
            <Text style={[styles.viewWordLinkText, { color: theme.textSecondary }]}>
              {addedId ? 'View word details →' : 'View saved word →'}
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>

      {/* Search sits at the bottom, within reach of the user's thumb. */}
      <View style={styles.searchRow}>
        <View style={styles.typeaheadWrap}>
          <TypeaheadInput
            value={query}
            onChangeText={(text) => {
              setQuery(text);
              setPhase('idle');
              setResult(null);
              setAddedId(null);
            }}
            onSelectSuggestion={(word) => handleLookup(word)}
            onSubmitEditing={() => handleLookup()}
            placeholder="Look up a word"
            dropdownPlacement="above"
          />
        </View>
        <Pressable
          onPress={() => handleLookup()}
          style={[styles.lookupButton, { backgroundColor: theme.backgroundElement }]}
        >
          <Text style={[styles.lookupButtonText, { color: theme.text }]}>Look up</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  results: { flex: 1 },
  resultsContent: { padding: Spacing.three },
  // zIndex keeps the suggestion list, which opens upwards, above the results.
  searchRow: { flexDirection: 'row', gap: Spacing.two, padding: Spacing.three, paddingTop: Spacing.two, zIndex: 10 },
  typeaheadWrap: { flex: 1 },
  lookupButton: { borderRadius: 10, paddingHorizontal: Spacing.three, justifyContent: 'center' },
  lookupButtonText: { fontSize: 16, fontWeight: '600' },
  spinner: { marginTop: Spacing.four },
  resultCard: { borderRadius: 12, padding: Spacing.three, gap: Spacing.two },
  wordRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  resultWord: { fontSize: 22, fontWeight: '700' },
  phoneticText: { fontSize: 15 },
  chooseHint: { fontSize: 13 },
  resultPartOfSpeech: { fontSize: 14, fontStyle: 'italic' },
  resultDefinition: { fontSize: 16, lineHeight: 22 },
  exampleText: { fontSize: 14, fontStyle: 'italic' },
  synonymsText: { fontSize: 13 },
  meaningBlock: { gap: Spacing.one },
  definitionOption: {
    flexDirection: 'row',
    gap: Spacing.two,
    borderRadius: 8,
    padding: Spacing.two,
  },
  radioIndicator: { fontSize: 14, lineHeight: 22 },
  definitionTextBlock: { flex: 1, gap: 2 },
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
