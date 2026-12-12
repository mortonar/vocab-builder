import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useVocabStore } from '@/store/vocabStore';

const AUTO_DISMISS_MS = 5000;

export function UndoToast() {
  const theme = useTheme();
  const lastDeleted = useVocabStore((state) => state.lastDeleted);
  const undoDelete = useVocabStore((state) => state.undoDelete);
  const dismissDeleteUndo = useVocabStore((state) => state.dismissDeleteUndo);

  useEffect(() => {
    if (!lastDeleted) return;
    const timeout = setTimeout(() => dismissDeleteUndo(), AUTO_DISMISS_MS);
    return () => clearTimeout(timeout);
  }, [lastDeleted, dismissDeleteUndo]);

  if (!lastDeleted) return null;

  return (
    <View style={[styles.container, { backgroundColor: theme.backgroundElement }]} testID="undo-toast">
      <Text style={[styles.message, { color: theme.text }]} numberOfLines={1}>
        “{lastDeleted.word}” deleted
      </Text>
      <Pressable onPress={undoDelete} hitSlop={8}>
        <Text style={[styles.undoText, { color: theme.text }]}>Undo</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: Spacing.three,
    right: Spacing.three,
    // Clears the tab bar height on screens that show one; floats a bit higher than
    // strictly necessary on screens without one (word detail, quiz session), which
    // is a fine tradeoff versus tracking per-route tab bar visibility here.
    bottom: 72,
    borderRadius: 10,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    elevation: 4,
  },
  message: { fontSize: 14, flex: 1 },
  undoText: { fontSize: 14, fontWeight: '700' },
});
