import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { normalizeTypedWord, withTypedWord } from '@vocab-builder/core';

import { ClearButton } from '@/components/ClearButton';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { confirmMissingWord, getSuggestions } from '@/services/wordSuggestions';

interface TypeaheadInputProps {
  value: string;
  onChangeText: (text: string) => void;
  onSelectSuggestion: (word: string) => void;
  onSubmitEditing?: () => void;
  placeholder?: string;
  /** Where the suggestion list opens. Use 'above' when the field sits at the bottom of the screen. */
  dropdownPlacement?: 'below' | 'above';
}

export function TypeaheadInput({
  value,
  onChangeText,
  onSelectSuggestion,
  onSubmitEditing,
  placeholder,
  dropdownPlacement = 'below',
}: TypeaheadInputProps) {
  const theme = useTheme();
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [isFocused, setIsFocused] = useState(false);
  // Closed after a pick or a search, until the user types again. Without this the
  // list stays open: the screen keeps the field focused when something is tapped,
  // and filling in the picked word brings up a fresh list of matches for it.
  const [dismissed, setDismissed] = useState(false);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  // Blur is applied after a short delay so a tap on a suggestion lands first.
  // Focusing again cancels it; otherwise a quick re-tap would be undone by the
  // late blur and the list would stay closed while the field is focused.
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (blurTimer.current) clearTimeout(blurTimer.current);
  }, []);
  const debouncedValue = useDebouncedValue(value, 120);

  useEffect(() => {
    let cancelled = false;
    getSuggestions(debouncedValue).then((results) => {
      if (!cancelled) setSuggestions(results);
    });
    return () => {
      cancelled = true;
    };
  }, [debouncedValue]);

  // A real word that the word list lacks, confirmed by the dictionary API. Checked after
  // a longer pause in typing than the list lookup, to keep API calls down; only checked
  // while the list is open, so a submitted search doesn't trigger a second request.
  const [confirmedWord, setConfirmedWord] = useState<string | null>(null);
  const wordToConfirm = useDebouncedValue(value, 400);
  const listWanted = isFocused && !dismissed;

  useEffect(() => {
    if (!listWanted) return;
    let cancelled = false;
    confirmMissingWord(wordToConfirm)
      .then((word) => {
        if (!cancelled && word) setConfirmedWord(word);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [wordToConfirm, listWanted]);

  const allSuggestions =
    confirmedWord && confirmedWord === normalizeTypedWord(value)
      ? withTypedWord(suggestions, confirmedWord)
      : suggestions;
  const showDropdown = listWanted && allSuggestions.length > 0;
  // Opening upwards, list the best match last so it sits next to the field.
  const orderedSuggestions = dropdownPlacement === 'above' ? [...allSuggestions].reverse() : allSuggestions;

  function closeDropdown() {
    setDismissed(true);
    inputRef.current?.blur();
  }

  function handleChangeText(text: string) {
    setDismissed(false);
    onChangeText(text);
  }

  // Clearing means the user wants another word, so leave them ready to type it.
  function handleClear() {
    handleChangeText('');
    const input = inputRef.current;
    // Android's Back button hides the keyboard but leaves the field focused, and focus()
    // does nothing on an already focused field. Blur first so the keyboard comes back.
    if (Platform.OS === 'android' && input?.isFocused() && !Keyboard.isVisible()) input.blur();
    input?.focus();
  }

  return (
    <View style={styles.container}>
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={handleChangeText}
        // Keep Android autofill out: it otherwise copies text between the app's fields.
        autoComplete="off"
        importantForAutofill="no"
        onSubmitEditing={() => {
          closeDropdown();
          onSubmitEditing?.();
        }}
        onFocus={() => {
          if (blurTimer.current) clearTimeout(blurTimer.current);
          blurTimer.current = null;
          setIsFocused(true);
        }}
        onBlur={() => {
          blurTimer.current = setTimeout(() => setIsFocused(false), 150);
        }}
        placeholder={placeholder}
        placeholderTextColor={theme.textSecondary}
        style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement }]}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
      />
      {value.length > 0 ? <ClearButton onPress={handleClear} /> : null}
      {showDropdown ? (
        <View
          testID="typeahead-suggestions"
          style={[
            styles.dropdown,
            dropdownPlacement === 'above' ? styles.dropdownAbove : styles.dropdownBelow,
            { backgroundColor: theme.backgroundElement },
          ]}
        >
          {orderedSuggestions.map((word) => (
            <Pressable
              key={word}
              onPress={() => {
                closeDropdown();
                onSelectSuggestion(word);
              }}
              style={({ pressed }) => [
                styles.suggestionRow,
                { backgroundColor: pressed ? theme.backgroundSelected : 'transparent' },
              ]}
            >
              <Text style={[styles.suggestionText, { color: theme.text }]}>{word}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { position: 'relative', zIndex: 10 },
  input: {
    borderRadius: 10,
    paddingLeft: Spacing.three,
    paddingRight: Spacing.three + 20,
    paddingVertical: Spacing.two,
    fontSize: 16,
  },
  dropdown: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderRadius: 10,
    paddingVertical: Spacing.one,
    zIndex: 20,
    elevation: 4,
  },
  dropdownBelow: { top: '100%', marginTop: Spacing.one },
  dropdownAbove: { bottom: '100%', marginBottom: Spacing.one },
  suggestionRow: { paddingVertical: Spacing.two, paddingHorizontal: Spacing.three },
  suggestionText: { fontSize: 15 },
});
