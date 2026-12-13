export type CommandResolution =
  | { kind: 'match'; name: string }
  | { kind: 'ambiguous'; candidates: string[] }
  | { kind: 'unknown' };

/**
 * Resolves what the user typed to a command name: an exact name always wins, otherwise
 * any unique prefix does (`lo` → `lookup`). An ambiguous prefix (`l` → list, lookup)
 * is reported with its candidates rather than guessed.
 */
export function resolveCommand(input: string, names: readonly string[]): CommandResolution {
  const typed = input.toLowerCase();
  if (!typed) return { kind: 'unknown' };
  if (names.includes(typed)) return { kind: 'match', name: typed };
  const candidates = names.filter((name) => name.startsWith(typed)).sort();
  if (candidates.length === 1) return { kind: 'match', name: candidates[0] };
  if (candidates.length > 1) return { kind: 'ambiguous', candidates };
  return { kind: 'unknown' };
}
