/**
 * Learn more about light and dark modes:
 * https://docs.expo.dev/guides/color-schemes/
 */

import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

export function useTheme() {
  const scheme = useColorScheme();
  // React Native 0.88 reports "no preference" as null rather than 'unspecified';
  // treat anything other than an explicit dark preference as light.
  const theme = scheme === 'dark' ? 'dark' : 'light';

  return Colors[theme];
}
