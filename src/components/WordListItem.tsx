import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { VocabWord } from '@/types/vocab';

interface WordListItemProps {
  word: VocabWord;
  onPress: () => void;
}

export function WordListItem({ word, onPress }: WordListItemProps) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.container,
        { backgroundColor: pressed ? theme.backgroundSelected : theme.backgroundElement },
      ]}
    >
      <View style={styles.textBlock}>
        <Text style={[styles.word, { color: theme.text }]}>{word.word}</Text>
        <Text style={[styles.definition, { color: theme.textSecondary }]} numberOfLines={2}>
          {word.definition}
        </Text>
      </View>
      {word.partOfSpeech ? (
        <Text style={[styles.partOfSpeech, { color: theme.textSecondary }]}>{word.partOfSpeech}</Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 12,
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.three,
    marginBottom: Spacing.two,
    gap: Spacing.two,
  },
  textBlock: { flex: 1, gap: 2 },
  word: { fontSize: 17, fontWeight: '600', textTransform: 'capitalize' },
  definition: { fontSize: 14 },
  partOfSpeech: { fontSize: 12, fontStyle: 'italic' },
});
