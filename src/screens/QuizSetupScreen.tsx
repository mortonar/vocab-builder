import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import { EmptyState } from '@/components/EmptyState';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { MIN_WORDS_TO_QUIZ } from '@/services/quizEngine';
import { useVocabStore } from '@/store/vocabStore';

export function QuizSetupScreen() {
  const theme = useTheme();
  const router = useRouter();
  const wordCount = useVocabStore((state) => Object.keys(state.words).length);

  if (wordCount < MIN_WORDS_TO_QUIZ) {
    return (
      <EmptyState
        title="Not enough words yet"
        message={`Add at least ${MIN_WORDS_TO_QUIZ} words to your list before taking a quiz.`}
      />
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <Text style={[styles.title, { color: theme.text }]}>Ready to quiz yourself?</Text>
      <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
        Match all {wordCount} of your words to their definitions.
      </Text>
      <Pressable
        onPress={() => router.push('/quiz/session')}
        style={[styles.startButton, { backgroundColor: theme.backgroundSelected }]}
      >
        <Text style={[styles.startButtonText, { color: theme.text }]}>Start quiz</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
    gap: Spacing.three,
  },
  title: { fontSize: 20, fontWeight: '700' },
  subtitle: { fontSize: 15, textAlign: 'center' },
  startButton: { borderRadius: 10, paddingVertical: Spacing.three, paddingHorizontal: Spacing.five },
  startButtonText: { fontSize: 16, fontWeight: '600' },
});
