import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useVocabStore } from '@/store/vocabStore';
import {
  answerMatch,
  createMatchingQuiz,
  isQuizFinished,
  MIN_WORDS_TO_QUIZ,
  remainingDefinitions as getRemainingDefinitions,
  remainingWords as getRemainingWords,
  type MatchingQuiz,
} from '@vocab-builder/core';

export function QuizSessionScreen() {
  const theme = useTheme();
  const router = useRouter();
  const words = useVocabStore((state) => state.words);
  const recordQuizResult = useVocabStore((state) => state.recordQuizResult);

  // Shuffled and batched once per quiz attempt (this screen remounts each time it's navigated to).
  const [quiz, setQuiz] = useState<MatchingQuiz>(() => createMatchingQuiz(Object.values(words)));
  const [selectedWordId, setSelectedWordId] = useState<string | null>(null);
  const [selectedDefinitionId, setSelectedDefinitionId] = useState<string | null>(null);
  const [mismatch, setMismatch] = useState(false);

  const totalWords = quiz.batches.reduce((sum, batch) => sum + batch.length, 0);
  if (totalWords < MIN_WORDS_TO_QUIZ) {
    return (
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <Text style={{ color: theme.text }}>Add at least {MIN_WORDS_TO_QUIZ} words to take a quiz.</Text>
      </View>
    );
  }

  const finished = isQuizFinished(quiz);
  const results = quiz.results;

  function evaluate(wordId: string, definitionId: string) {
    const { quiz: next, outcome } = answerMatch(quiz, wordId, definitionId);
    setSelectedWordId(null);
    setSelectedDefinitionId(null);
    if (!outcome) return;
    setQuiz(next);
    if (outcome.correct) {
      recordQuizResult(wordId, outcome.result.wasCorrect);
      setMismatch(false);
    } else {
      setMismatch(true);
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
          onPress={() => router.replace('/words')}
          style={[styles.doneButton, { backgroundColor: theme.backgroundSelected }]}
        >
          <Text style={[styles.doneButtonText, { color: theme.text }]}>Done</Text>
        </Pressable>
      </ScrollView>
    );
  }

  const remainingWords = getRemainingWords(quiz);
  const remainingDefinitions = getRemainingDefinitions(quiz);

  return (
    // Scrollable so full-length definitions never get cut off on small screens.
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.background }}
      contentContainerStyle={styles.batchContent}
    >
      <Text style={[styles.progress, { color: theme.textSecondary }]}>
        Batch {quiz.batchIndex + 1} of {quiz.batches.length}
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
