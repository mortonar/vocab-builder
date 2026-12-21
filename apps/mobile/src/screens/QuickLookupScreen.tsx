import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';

import { SpeakButton } from '@/components/SpeakButton';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { addInputFromLookup, lookupWord, wordFromSelection, type LookupResult } from '@vocab-builder/core';
import { findByWord, useVocabStore } from '@/store/vocabStore';

interface QuickLookupScreenProps {
  /** Raw text from the link — usually what was highlighted in another app. */
  text: string | undefined;
  /** True when opened from Android's text-selection menu, so "Done" returns to that app. */
  fromSelection: boolean;
}

const DEFAULT_PREFERRED_KEY = '0-0';

/**
 * A compact look-up-and-save screen, opened by `vocabbuilder://lookup?word=…` — on Android,
 * from the "Vocab Builder" entry in the text-selection menu of any app.
 */
export function QuickLookupScreen({ text, fromSelection }: QuickLookupScreenProps) {
  const theme = useTheme();
  const router = useRouter();
  const addWord = useVocabStore((state) => state.addWord);

  const word = wordFromSelection(text);
  const [result, setResult] = useState<LookupResult | null>(null);
  const [preferredKey, setPreferredKey] = useState(DEFAULT_PREFERRED_KEY);
  const [manualDefinition, setManualDefinition] = useState('');
  const [addedId, setAddedId] = useState<string | null>(null);
  const latestRequestId = useRef(0);

  const runLookup = useCallback(async (target: string) => {
    const requestId = ++latestRequestId.current;
    setResult(null);
    setAddedId(null);
    setPreferredKey(DEFAULT_PREFERRED_KEY);
    setManualDefinition('');
    const lookupResult = await lookupWord(target);
    // A newer selection may have arrived while this lookup was in flight.
    if (latestRequestId.current === requestId) setResult(lookupResult);
  }, []);

  useEffect(() => {
    if (word) runLookup(word);
  }, [word, runLookup]);

  const wordToAdd = result?.status === 'found' ? result.word : word;
  const existingEntry = useVocabStore((state) => (wordToAdd ? findByWord(state.words, wordToAdd) : undefined));
  const alreadySaved = !addedId && existingEntry !== undefined;
  const savedId = addedId ?? existingEntry?.id ?? null;

  function close() {
    // Opened from another app's text selection: go straight back to it.
    if (fromSelection && Platform.OS === 'android') {
      BackHandler.exitApp();
    } else if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  }

  function openSavedWord() {
    if (savedId) router.replace({ pathname: '/word/[id]', params: { id: savedId } });
  }

  function handleQuickAdd() {
    if (result?.status !== 'found') return;
    const [meaningIndex, definitionIndex] = preferredKey.split('-').map(Number);
    const input = addInputFromLookup(result, meaningIndex, definitionIndex);
    if (!input) return;
    const outcome = addWord(input);
    if (outcome.ok) setAddedId(outcome.id);
  }

  function handleManualAdd() {
    const definition = manualDefinition.trim();
    if (!word || !definition) return;
    const outcome = addWord({ word, definition, source: 'manual' });
    if (outcome.ok) setAddedId(outcome.id);
  }

  const definitionCount =
    result?.status === 'found' ? result.meanings.reduce((sum, meaning) => sum + meaning.definitions.length, 0) : 0;

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]} testID="quick-lookup-screen">
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {!word ? (
          <Text style={[styles.message, { color: theme.text }]}>
            That selection doesn't look like a word. Highlight a single word or short phrase and try again.
          </Text>
        ) : !result ? (
          <>
            <Text style={[styles.word, { color: theme.text }]}>{word}</Text>
            <ActivityIndicator style={styles.spinner} color={theme.text} />
          </>
        ) : result.status === 'found' ? (
          <>
            <View style={styles.wordRow}>
              <Text style={[styles.word, { color: theme.text }]}>{result.word}</Text>
              {result.phonetic ? (
                <Text style={[styles.phonetic, { color: theme.textSecondary }]}>{result.phonetic}</Text>
              ) : null}
              <SpeakButton word={result.word} />
            </View>
            {definitionCount > 1 && !savedId ? (
              <Text style={[styles.hint, { color: theme.textSecondary }]}>Choose which definition to save:</Text>
            ) : null}
            {result.meanings.map((meaning, meaningIndex) => (
              <View key={`${meaning.partOfSpeech}-${meaningIndex}`} style={styles.meaningBlock}>
                <Text style={[styles.partOfSpeech, { color: theme.textSecondary }]}>{meaning.partOfSpeech}</Text>
                {meaning.definitions.map((definition, definitionIndex) => {
                  const key = `${meaningIndex}-${definitionIndex}`;
                  const selected = key === preferredKey && definitionCount > 1 && !savedId;
                  return (
                    <Pressable
                      key={key}
                      disabled={!!savedId}
                      onPress={() => setPreferredKey(key)}
                      style={[styles.definitionOption, selected && { backgroundColor: theme.backgroundSelected }]}
                    >
                      <Text style={[styles.definition, { color: theme.text }]}>{definition.definition}</Text>
                      {definition.example ? (
                        <Text style={[styles.example, { color: theme.textSecondary }]}>“{definition.example}”</Text>
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </>
        ) : result.status === 'not_found' ? (
          <>
            <Text style={[styles.word, { color: theme.text }]}>{word}</Text>
            <Text style={[styles.message, { color: theme.text }]}>No definition found.</Text>
            {!savedId ? (
              <TextInput
                value={manualDefinition}
                onChangeText={setManualDefinition}
                placeholder="Enter a definition"
                placeholderTextColor={theme.textSecondary}
                autoComplete="off"
                importantForAutofill="no"
                multiline
                style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement }]}
              />
            ) : null}
          </>
        ) : (
          <>
            <Text style={[styles.word, { color: theme.text }]}>{word}</Text>
            <Text style={[styles.message, { color: theme.text }]}>{result.message}</Text>
            <Pressable
              onPress={() => runLookup(word)}
              style={[styles.button, styles.inlineButton, { backgroundColor: theme.backgroundElement }]}
            >
              <Text style={[styles.buttonText, { color: theme.text }]}>Try again</Text>
            </Pressable>
          </>
        )}
      </ScrollView>

      <View style={styles.footer}>
        {addedId ? (
          <Text style={[styles.status, { color: theme.textSecondary }]}>Added to your word list.</Text>
        ) : alreadySaved ? (
          <Text style={[styles.status, { color: theme.textSecondary }]}>Already in your word list.</Text>
        ) : null}
        <View style={styles.actions}>
          {savedId ? (
            <Pressable onPress={openSavedWord} style={[styles.button, { backgroundColor: theme.backgroundElement }]}>
              <Text style={[styles.buttonText, { color: theme.text }]}>Open word</Text>
            </Pressable>
          ) : result?.status === 'found' ? (
            <Pressable onPress={handleQuickAdd} style={[styles.button, { backgroundColor: theme.backgroundSelected }]}>
              <Text style={[styles.buttonText, { color: theme.text }]}>+ Add to my words</Text>
            </Pressable>
          ) : result?.status === 'not_found' ? (
            <Pressable
              onPress={handleManualAdd}
              disabled={!manualDefinition.trim()}
              style={[
                styles.button,
                { backgroundColor: theme.backgroundSelected, opacity: manualDefinition.trim() ? 1 : 0.5 },
              ]}
            >
              <Text style={[styles.buttonText, { color: theme.text }]}>+ Add to my words</Text>
            </Pressable>
          ) : null}
          <Pressable onPress={close} style={[styles.button, { backgroundColor: theme.backgroundElement }]}>
            <Text style={[styles.buttonText, { color: theme.text }]}>Done</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.four, gap: Spacing.two },
  wordRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexWrap: 'wrap' },
  word: { fontSize: 28, fontWeight: '700' },
  phonetic: { fontSize: 16 },
  spinner: { marginTop: Spacing.four },
  hint: { fontSize: 13, marginTop: Spacing.one },
  meaningBlock: { gap: Spacing.one, marginTop: Spacing.two },
  partOfSpeech: { fontSize: 15, fontStyle: 'italic' },
  definitionOption: { borderRadius: 8, padding: Spacing.two },
  definition: { fontSize: 16, lineHeight: 23 },
  example: { fontSize: 14, fontStyle: 'italic', marginTop: Spacing.half },
  message: { fontSize: 16, lineHeight: 23 },
  input: { fontSize: 16, lineHeight: 23, borderRadius: 10, padding: Spacing.three, minHeight: 90 },
  footer: { padding: Spacing.four, paddingTop: Spacing.two, gap: Spacing.two },
  status: { fontSize: 14, textAlign: 'center' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: Spacing.two },
  button: { borderRadius: 8, paddingVertical: Spacing.two, paddingHorizontal: Spacing.three },
  inlineButton: { alignSelf: 'flex-start' },
  buttonText: { fontSize: 15, fontWeight: '600' },
});
