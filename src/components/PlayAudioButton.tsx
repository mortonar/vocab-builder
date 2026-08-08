import { Pressable, StyleSheet, Text } from 'react-native';
import { useAudioPlayer } from 'expo-audio';

interface PlayAudioButtonProps {
  audioUrl: string;
}

export function PlayAudioButton({ audioUrl }: PlayAudioButtonProps) {
  const player = useAudioPlayer(audioUrl);

  return (
    <Pressable onPress={() => player.play()} hitSlop={8} style={styles.button} accessibilityLabel="Play pronunciation">
      <Text style={styles.icon}>🔊</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { padding: 4 },
  icon: { fontSize: 16 },
});
