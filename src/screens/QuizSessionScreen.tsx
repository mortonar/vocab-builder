import { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { chunkIntoBatches, MIN_WORDS_TO_QUIZ, QUIZ_BATCH_SIZE, shuffle } from '@/services/quizEngine';
import { useVocabStore } from '@/store/vocabStore';
import type { VocabWord } from '@/types/vocab';

interface QuizResult {
  id: string;
  word: string;
  wasCorrect: boolean;
}

export function QuizSessionScreen() {
  const theme = useTheme();
  const router = useRouter();
  const words = useVocabStore((state) => state.words);
  const recordQuizResult = useVocabStore((state) => state.recordQuizResult);

  // Shuffle once per quiz attempt (this screen remounts each time it's navigated to).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const pool = useMemo<VocabWord[]>(() => shuffle(Object.values(words)), []);
  const batches = useMemo(() => chunkIntoBatches(pool, QUIZ_BATCH_SIZE), [pool]);

  const [batchIndex, setBatchIndex] = useState(0);
  const [matchedInBatch, setMatchedInBatch] = useState<Set<string>>(new Set());
  const [selectedWordId, setSelectedWordId] = useState<string | null>(null);
  const [selectedDefinitionId, setSelectedDefinitionId] = useState<string | null>(null);
  const [mismatch, setMismatch] = useState(false);
  const [results, setResults] = useState<QuizResult[]>([]);
  const mistakes = useRef<Set<string>>(new Set());

  const currentBatch = batches[batchIndex] ?? [];
  const definitionOrder = useMemo(
    () => shuffle(currentBatch),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [batchIndex, batches],
  );

  if (pool.length < MIN_WORDS_TO_QUIZ) {
    return (
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <Text style={{ color: theme.text }}>Add at least {MIN_WORDS_TO_QUIZ} words to take a quiz.</Text>
      </View>
    );
  }

  const finished = batchIndex >= batches.length;

  function evaluate(wordId: string, definitionId: string) {
    if (wordId === definitionId) {
      const wasCorrect = !mistakes.current.has(wordId);
      recordQuizResult(wordId, wasCorrect);
      setResults((prev) => [...prev, { id: wordId, word: words[wordId].word, wasCorrect }]);

      const nextMatched = new Set(matchedInBatch).add(wordId);
      setMismatch(false);
      setSelectedWordId(null);
      setSelectedDefinitionId(null);

      if (nextMatched.size === currentBatch.length) {
        setBatchIndex((index) => index + 1);
        setMatchedInBatch(new Set());
      } else {
        setMatchedInBatch(nextMatched);
      }
    } else {
      mistakes.current.add(wordId);
      setMismatch(true);
      setSelectedWordId(null);
      setSelectedDefinitionId(null);
    }
  }

  function handleSelectWord(id: string) {
    setMismatch(false);
    setSelectedWordId(id);
    if (selectedDefinitionId) evaluate(id, selectedDefinitionId);
  }

  function handleSelectDefinition(id: string) {
    setMismatch(false);
    setSelectedDefinitionId(id);
    if (selectedWordId) evaluate(selectedWordId, id);
  }

  if (finished) {
    const correctCount = results.filter((result) => result.wasCorrect).length;
    return (
      <ScrollView style={[styles.container, { backgroundColor: theme.background }]}>
        <Text style={[styles.resultsTitle, { color: theme.text }]}>Quiz complete</Text>
        <Text style={[styles.resultsScore, { color: theme.text }]}>
          {correctCount} / {results.length} correct
        </Text>
        {results.map((result) => (
          <View key={result.id} style={styles.resultRow}>
            <Text style={[styles.resultWord, { color: theme.text }]}>{result.word}</Text>
            <Text style={[styles.resultStatus, { color: result.wasCorrect ? '#3A9A5C' : '#D64545' }]}>
              {result.wasCorrect ? 'Correct' : 'Missed'}
            </Text>
          </View>
        ))}
        <Pressable
          onPress={() => router.replace('/')}
          style={[styles.doneButton, { backgroundColor: theme.backgroundSelected }]}
        >
          <Text style={[styles.doneButtonText, { color: theme.text }]}>Done</Text>
        </Pressable>
      </ScrollView>
    );
  }

  const remainingWords = currentBatch.filter((word) => !matchedInBatch.has(word.id));
  const remainingDefinitions = definitionOrder.filter((word) => !matchedInBatch.has(word.id));

  return (
    // Scrollable so full-length definitions never get cut off on small screens.
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.background }}
      contentContainerStyle={styles.batchContent}
    >
      <Text style={[styles.progress, { color: theme.textSecondary }]}>
        Batch {batchIndex + 1} of {batches.length}
      </Text>
      {mismatch ? <Text style={styles.mismatchText}>Not a match — try again.</Text> : null}
      <View style={styles.columns}>
        <View style={styles.column} testID="quiz-words-column">
          {remainingWords.map((word) => (
            <Pressable
              key={word.id}
              onPress={() => handleSelectWord(word.id)}
              style={[
                styles.chip,
                { backgroundColor: theme.backgroundElement },
                selectedWordId === word.id && { backgroundColor: theme.backgroundSelected },
              ]}
            >
              <Text style={[styles.chipText, { color: theme.text }]}>{word.word}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.column} testID="quiz-definitions-column">
          {remainingDefinitions.map((word) => (
            <Pressable
              key={word.id}
              onPress={() => handleSelectDefinition(word.id)}
              style={[
                styles.chip,
                { backgroundColor: theme.backgroundElement },
                selectedDefinitionId === word.id && { backgroundColor: theme.backgroundSelected },
              ]}
            >
              <Text style={[styles.chipText, { color: theme.text }]}>{word.definition}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: Spacing.three },
  progress: { fontSize: 14, marginBottom: Spacing.two },
  mismatchText: { color: '#D64545', fontSize: 14, marginBottom: Spacing.two },
  batchContent: { padding: Spacing.three, flexGrow: 1 },
  columns: { flexDirection: 'row', gap: Spacing.two, alignItems: 'flex-start' },
  column: { flex: 1, gap: Spacing.two },
  chip: { borderRadius: 10, padding: Spacing.two, minHeight: 56, justifyContent: 'center' },
  chipText: { fontSize: 14 },
  resultsTitle: { fontSize: 22, fontWeight: '700', marginBottom: Spacing.one },
  resultsScore: { fontSize: 17, marginBottom: Spacing.three },
  resultRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#8888',
  },
  resultWord: { fontSize: 16 },
  resultStatus: { fontSize: 14, fontWeight: '600' },
  doneButton: { borderRadius: 10, paddingVertical: Spacing.three, alignItems: 'center', marginTop: Spacing.four },
  doneButtonText: { fontSize: 16, fontWeight: '600' },
});
