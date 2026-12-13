import type { DictionaryMeaning, VocabWord } from '@vocab-builder/core';

import type { Styles } from './io.ts';

/** Shortens `text` to `width` characters with an ellipsis. */
export function truncate(text: string, width: number): string {
  if (width <= 1) return text.length > 0 ? '…' : '';
  return text.length <= width ? text : `${text.slice(0, width - 1)}…`;
}

export function formatDate(timestamp: number): string {
  return timestamp > 0 ? new Date(timestamp).toISOString().slice(0, 10) : 'unknown';
}

export function quizSummary(word: VocabWord): string {
  const { correctCount, incorrectCount } = word.stats;
  const total = correctCount + incorrectCount;
  return total === 0 ? 'not quizzed yet' : `${correctCount} right, ${incorrectCount} missed`;
}

/** Numbered definitions grouped by part of speech, as shown by `lookup` and the `add` picker. */
export function formatMeanings(meanings: readonly DictionaryMeaning[], s: Styles): string[] {
  const lines: string[] = [];
  let n = 0;
  for (const meaning of meanings) {
    lines.push(s.dim(meaning.partOfSpeech || 'other'));
    for (const definition of meaning.definitions) {
      n++;
      lines.push(`  ${s.bold(`${n}.`)} ${definition.definition}`);
      if (definition.example) lines.push(`     ${s.dim(`“${definition.example}”`)}`);
      if (definition.synonyms.length) lines.push(`     ${s.dim('Synonyms:')} ${definition.synonyms.join(', ')}`);
      if (definition.antonyms.length) lines.push(`     ${s.dim('Antonyms:')} ${definition.antonyms.join(', ')}`);
    }
  }
  return lines;
}

/** Flattened [meaningIndex, definitionIndex] pairs in the order formatMeanings numbers them. */
export function definitionIndexes(meanings: readonly DictionaryMeaning[]): [number, number][] {
  return meanings.flatMap((meaning, m) => meaning.definitions.map((_, d): [number, number] => [m, d]));
}

export function formatWordDetail(word: VocabWord, s: Styles): string[] {
  const heading = [s.bold(word.word), word.phonetic && s.dim(word.phonetic), word.partOfSpeech && s.dim(word.partOfSpeech)]
    .filter(Boolean)
    .join('  ');
  const lines = [heading, `  ${word.definition}`];
  if (word.example) lines.push(`  ${s.dim('Example:')} ${word.example}`);
  if (word.synonyms?.length) lines.push(`  ${s.dim('Synonyms:')} ${word.synonyms.join(', ')}`);
  if (word.antonyms?.length) lines.push(`  ${s.dim('Antonyms:')} ${word.antonyms.join(', ')}`);
  if (word.note) lines.push(`  ${s.dim('Note:')} ${word.note}`);

  const others = (word.meanings ?? []).flatMap((meaning, m) =>
    meaning.definitions
      .filter((_, d) => !(m === word.preferredMeaningIndex && d === word.preferredDefinitionIndex))
      .map((definition) => `    ${s.dim(meaning.partOfSpeech)}  ${definition.definition}`),
  );
  if (others.length) lines.push(`  ${s.dim('Other definitions:')}`, ...others);

  const source = word.source === 'api' ? 'from dictionary' : 'entered manually';
  lines.push(s.dim(`  Quiz: ${quizSummary(word)} · added ${formatDate(word.createdAt)} · ${source}`));
  return lines;
}
