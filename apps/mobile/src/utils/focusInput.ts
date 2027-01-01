import { Keyboard, Platform, type TextInput } from 'react-native';
import type { ComponentRef } from 'react';

/** Focuses a text field and makes sure the on-screen keyboard is open. */
export function focusInput(input: ComponentRef<typeof TextInput> | null) {
  // Android's Back button hides the keyboard but leaves the field focused, and focus()
  // does nothing on an already focused field. Blur first so the keyboard comes back.
  if (Platform.OS === 'android' && input?.isFocused() && !Keyboard.isVisible()) input.blur();
  input?.focus();
}
