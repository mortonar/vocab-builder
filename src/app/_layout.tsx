import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { useColorScheme, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useVocabStore } from '@/store/vocabStore';

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const hasHydrated = useVocabStore((state) => state.hasHydrated);

  return (
    <SafeAreaProvider>
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        {hasHydrated ? (
          <Stack>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="word/[id]" options={{ title: 'Word' }} />
            <Stack.Screen name="quiz/session" options={{ title: 'Quiz', headerBackVisible: false }} />
          </Stack>
        ) : (
          <View style={{ flex: 1, backgroundColor: colorScheme === 'dark' ? '#000' : '#fff' }} />
        )}
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
