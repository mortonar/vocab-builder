import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import * as Speech from 'expo-speech';

interface SpeakButtonProps {
  word: string;
}

export function SpeakButton({ word }: SpeakButtonProps) {
  const [failed, setFailed] = useState(false);

  function handlePress() {
    setFailed(false);
    Speech.speak(word, {
      onError: () => setFailed(true),
    });
  }

  return (
    <Pressable
      onPress={handlePress}
      hitSlop={8}
      style={styles.button}
      accessibilityLabel={failed ? "Couldn't play pronunciation" : 'Play pronunciation'}
    >
      <Text style={styles.icon}>{failed ? '🔇' : '🔊'}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { padding: 4 },
  icon: { fontSize: 16 },
});
