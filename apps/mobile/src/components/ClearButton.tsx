import { Pressable, StyleSheet, Text } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

interface ClearButtonProps {
  onPress: () => void;
}

export function ClearButton({ onPress }: ClearButtonProps) {
  const theme = useTheme();
  return (
    <Pressable onPress={onPress} hitSlop={8} style={styles.button} accessibilityLabel="Clear">
      <Text style={[styles.text, { color: theme.textSecondary }]}>✕</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    position: 'absolute',
    right: 10,
    top: 0,
    bottom: 0,
    width: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { fontSize: 15 },
});
