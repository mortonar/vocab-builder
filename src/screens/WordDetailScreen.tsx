import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';

import { SpeakButton } from '@/components/SpeakButton';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { getWord, useVocabStore } from '@/store/vocabStore';

interface WordDetailScreenProps {
  id: string;
}

export function WordDetailScreen({ id }: WordDetailScreenProps) {
  const theme = useTheme();
  const router = useRouter();
  const word = useVocabStore((state) => getWord(state.words, id));
  const removeWord = useVocabStore((state) => state.removeWord);
  const updateWord = useVocabStore((state) => state.updateWord);

  const [isEditing, setIsEditing] = useState(false);
  const [draftDefinition, setDraftDefinition] = useState(word?.definition ?? '');
  const [isEditingNote, setIsEditingNote] = useState(false);
  const [draftNote, setDraftNote] = useState(word?.note ?? '');

  if (!word) {
    return (
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <Text style={{ color: theme.text }}>This word no longer exists.</Text>
      </View>
    );
  }

  const { correctCount, incorrectCount } = word.stats;
  const totalAnswered = correctCount + incorrectCount;

  const totalDefinitions = word.meanings?.reduce((sum, meaning) => sum + meaning.definitions.length, 0) ?? 0;
  const hasAlternateDefinitions = totalDefinitions > 1;
  const preferredMeaningIndex = word.preferredMeaningIndex ?? 0;
  const preferredDefinitionIndex = word.preferredDefinitionIndex ?? 0;

  return (
    <ScrollView style={[styles.container, { backgroundColor: theme.background }]} testID="word-detail-screen">
      <View style={styles.wordRow}>
        <Text style={[styles.word, { color: theme.text }]}>{word.word}</Text>
        {word.phonetic ? (
          <Text style={[styles.phoneticText, { color: theme.textSecondary }]}>{word.phonetic}</Text>
        ) : null}
        <SpeakButton word={word.word} />
      </View>
      {word.partOfSpeech ? (
        <Text style={[styles.partOfSpeech, { color: theme.textSecondary }]}>{word.partOfSpeech}</Text>
      ) : null}

      {hasAlternateDefinitions ? (
        <Text style={[styles.preferredLabel, { color: theme.textSecondary }]}>Preferred definition</Text>
      ) : null}

      {isEditing ? (
        <View style={styles.editBlock}>
          <TextInput
            value={draftDefinition}
            onChangeText={setDraftDefinition}
            // Keep Android autofill out: it otherwise copies text between the app's fields.
            autoComplete="off"
            importantForAutofill="no"
            multiline
            style={[
              styles.definitionInput,
              { color: theme.text, backgroundColor: theme.backgroundElement },
            ]}
          />
          <View style={styles.editActions}>
            <Pressable
              onPress={() => {
                setDraftDefinition(word.definition);
                setIsEditing(false);
              }}
              style={[styles.button, { backgroundColor: theme.backgroundElement }]}
            >
              <Text style={[styles.buttonText, { color: theme.text }]}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                const trimmed = draftDefinition.trim();
                if (trimmed) {
                  updateWord(id, { definition: trimmed });
                }
                setIsEditing(false);
              }}
              style={[styles.button, { backgroundColor: theme.backgroundSelected }]}
            >
              <Text style={[styles.buttonText, { color: theme.text }]}>Save</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <Pressable onPress={() => setIsEditing(true)}>
          <Text style={[styles.definition, { color: theme.text }]}>{word.definition}</Text>
          <Text style={[styles.editHint, { color: theme.textSecondary }]}>Tap to edit</Text>
        </Pressable>
      )}

      {word.example ? (
        <Text style={[styles.exampleText, { color: theme.textSecondary }]}>“{word.example}”</Text>
      ) : null}
      {word.synonyms && word.synonyms.length > 0 ? (
        <Text style={[styles.synonymsText, { color: theme.textSecondary }]}>
          Synonyms: {word.synonyms.join(', ')}
        </Text>
      ) : null}
      {word.antonyms && word.antonyms.length > 0 ? (
        <Text style={[styles.synonymsText, { color: theme.textSecondary }]}>
          Antonyms: {word.antonyms.join(', ')}
        </Text>
      ) : null}

      {hasAlternateDefinitions ? (
        <View style={styles.allDefinitionsSection} testID="all-definitions">
          <Text style={[styles.noteLabel, { color: theme.textSecondary }]}>All definitions</Text>
          {word.meanings!.map((meaning, meaningIndex) => (
            <View key={`${meaning.partOfSpeech}-${meaningIndex}`} style={styles.meaningBlock}>
              <Text style={[styles.partOfSpeech, { color: theme.textSecondary }]}>{meaning.partOfSpeech}</Text>
              {meaning.definitions.map((definition, definitionIndex) => {
                const isPreferred =
                  meaningIndex === preferredMeaningIndex && definitionIndex === preferredDefinitionIndex;
                return (
                  <View key={definitionIndex} style={styles.allDefinitionRow}>
                    <Text style={[styles.allDefinitionText, { color: theme.text }]}>
                      {definition.definition}
                      {isPreferred ? (
                        <Text style={[styles.preferredTag, { color: theme.textSecondary }]}> · Preferred</Text>
                      ) : null}
                    </Text>
                    {definition.example ? (
                      <Text style={[styles.exampleText, { color: theme.textSecondary }]}>
                        “{definition.example}”
                      </Text>
                    ) : null}
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      ) : null}

      {totalAnswered > 0 ? (
        <Text style={[styles.stats, { color: theme.textSecondary }]}>
          Answered correctly {correctCount}/{totalAnswered} times in quizzes
        </Text>
      ) : null}

      <View style={styles.noteSection}>
        <Text style={[styles.noteLabel, { color: theme.textSecondary }]}>Note</Text>
        {isEditingNote ? (
          <View style={styles.editBlock}>
            <TextInput
              value={draftNote}
              onChangeText={setDraftNote}
              // Keep Android autofill out: it otherwise copies text between the app's fields.
              autoComplete="off"
              importantForAutofill="no"
              multiline
              placeholder="Add a note"
              placeholderTextColor={theme.textSecondary}
              style={[styles.noteInput, { color: theme.text, backgroundColor: theme.backgroundElement }]}
            />
            <View style={styles.editActions}>
              <Pressable
                onPress={() => {
                  setDraftNote(word.note ?? '');
                  setIsEditingNote(false);
                }}
                style={[styles.button, { backgroundColor: theme.backgroundElement }]}
              >
                <Text style={[styles.buttonText, { color: theme.text }]}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  updateWord(id, { note: draftNote.trim() || undefined });
                  setIsEditingNote(false);
                }}
                style={[styles.button, { backgroundColor: theme.backgroundSelected }]}
              >
                <Text style={[styles.buttonText, { color: theme.text }]}>Save</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <Pressable onPress={() => setIsEditingNote(true)}>
            <Text style={[styles.noteText, { color: word.note ? theme.text : theme.textSecondary }]}>
              {word.note || 'Add a note'}
            </Text>
          </Pressable>
        )}
      </View>

      <Pressable
        onPress={() => {
          removeWord(id);
          router.back();
        }}
        style={[styles.deleteButton, { backgroundColor: theme.backgroundElement }]}
      >
        <Text style={styles.deleteButtonText}>Delete word</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: Spacing.four },
  wordRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  word: { fontSize: 28, fontWeight: '700' },
  phoneticText: { fontSize: 16 },
  partOfSpeech: { fontSize: 15, fontStyle: 'italic', marginTop: Spacing.half },
  preferredLabel: { fontSize: 13, fontWeight: '600', marginTop: Spacing.three },
  definition: { fontSize: 18, marginTop: Spacing.three, lineHeight: 26 },
  exampleText: { fontSize: 15, fontStyle: 'italic', marginTop: Spacing.two },
  synonymsText: { fontSize: 14, marginTop: Spacing.one },
  editHint: { fontSize: 12, marginTop: Spacing.two },
  editBlock: { marginTop: Spacing.three, gap: Spacing.two },
  definitionInput: { fontSize: 18, lineHeight: 26, borderRadius: 10, padding: Spacing.three, minHeight: 100 },
  editActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: Spacing.two },
  button: { borderRadius: 8, paddingVertical: Spacing.two, paddingHorizontal: Spacing.three },
  buttonText: { fontSize: 15, fontWeight: '600' },
  stats: { fontSize: 14, marginTop: Spacing.four },
  allDefinitionsSection: { marginTop: Spacing.four, gap: Spacing.two },
  meaningBlock: { gap: Spacing.one },
  allDefinitionRow: { gap: 2 },
  allDefinitionText: { fontSize: 15, lineHeight: 21 },
  preferredTag: { fontSize: 13, fontWeight: '600' },
  noteSection: { marginTop: Spacing.four },
  noteLabel: { fontSize: 13, fontWeight: '600', marginBottom: Spacing.one },
  noteText: { fontSize: 15, lineHeight: 22 },
  noteInput: { fontSize: 15, lineHeight: 22, borderRadius: 10, padding: Spacing.three, minHeight: 70 },
  deleteButton: {
    marginTop: Spacing.six,
    borderRadius: 10,
    paddingVertical: Spacing.three,
    alignItems: 'center',
  },
  deleteButtonText: { color: '#D64545', fontSize: 16, fontWeight: '600' },
});
