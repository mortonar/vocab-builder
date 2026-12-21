import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { useColorScheme, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { UndoToast } from '@/components/UndoToast';
import { useVocabStore } from '@/store/vocabStore';

// Keeps the tabs underneath screens opened straight from a deep link (e.g. the text-selection
// lookup), so leaving them lands in the app instead of an empty stack.
export const unstable_settings = { anchor: '(tabs)' };

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const hasHydrated = useVocabStore((state) => state.hasHydrated);

  return (
    <SafeAreaProvider>
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        {hasHydrated ? (
          <View style={{ flex: 1 }}>
            {/* SDK 58 makes Stack headers transparent on iOS 26+, letting content slide
                underneath them; these screens are laid out for an opaque header. */}
            <Stack screenOptions={{ headerTransparent: false }}>
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen name="word/[id]" options={{ title: 'Word' }} />
              <Stack.Screen name="quiz/session" options={{ title: 'Quiz', headerBackVisible: false }} />
              <Stack.Screen name="lookup" options={{ title: 'Look up', presentation: 'modal' }} />
            </Stack>
            <UndoToast />
          </View>
        ) : (
          <View style={{ flex: 1, backgroundColor: colorScheme === 'dark' ? '#000' : '#fff' }} />
        )}
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
