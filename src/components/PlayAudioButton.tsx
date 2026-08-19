import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';

interface PlayAudioButtonProps {
  audioUrl: string;
}

// Generous enough for a real network fetch of a short pronunciation clip; if playback
// hasn't visibly started by then, treat it as failed rather than staying silent forever.
const PLAYBACK_START_TIMEOUT_MS = 4000;

export function PlayAudioButton({ audioUrl }: PlayAudioButtonProps) {
  const player = useAudioPlayer(audioUrl);
  const status = useAudioPlayerStatus(player);
  const [failed, setFailed] = useState(false);
  const attemptId = useRef(0);
  const hasStarted = useRef(false);

  useEffect(() => {
    if (status.playing || status.currentTime > 0) {
      hasStarted.current = true;
      setFailed(false);
    }
  }, [status.playing, status.currentTime]);

  function handlePress() {
    setFailed(false);
    hasStarted.current = false;
    player.play();
    const thisAttempt = ++attemptId.current;
    setTimeout(() => {
      if (attemptId.current === thisAttempt && !hasStarted.current) {
        setFailed(true);
      }
    }, PLAYBACK_START_TIMEOUT_MS);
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
