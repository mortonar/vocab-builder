import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { ClearButton } from '@/components/ClearButton';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { getSuggestions } from '@/services/wordSuggestions';

interface TypeaheadInputProps {
  value: string;
  onChangeText: (text: string) => void;
  onSelectSuggestion: (word: string) => void;
  onSubmitEditing?: () => void;
  placeholder?: string;
}

export function TypeaheadInput({
  value,
  onChangeText,
  onSelectSuggestion,
  onSubmitEditing,
  placeholder,
}: TypeaheadInputProps) {
  const theme = useTheme();
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [isFocused, setIsFocused] = useState(false);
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

  const showDropdown = isFocused && suggestions.length > 0;

  return (
    <View style={styles.container}>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        // Keep Android autofill out: it otherwise copies text between the app's fields.
        autoComplete="off"
        importantForAutofill="no"
        onSubmitEditing={onSubmitEditing}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setTimeout(() => setIsFocused(false), 150)}
        placeholder={placeholder}
        placeholderTextColor={theme.textSecondary}
        style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundElement }]}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
      />
      {value.length > 0 ? <ClearButton onPress={() => onChangeText('')} /> : null}
      {showDropdown ? (
        <View style={[styles.dropdown, { backgroundColor: theme.backgroundElement }]}>
          {suggestions.map((word) => (
            <Pressable
              key={word}
              onPress={() => onSelectSuggestion(word)}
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
    top: '100%',
    left: 0,
    right: 0,
    marginTop: Spacing.one,
    borderRadius: 10,
    paddingVertical: Spacing.one,
    zIndex: 20,
    elevation: 4,
  },
  suggestionRow: { paddingVertical: Spacing.two, paddingHorizontal: Spacing.three },
  suggestionText: { fontSize: 15 },
});
