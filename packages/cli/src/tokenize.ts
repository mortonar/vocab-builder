export interface TokenizedLine {
  /** Complete tokens before the one being typed. */
  tokens: string[];
  /** The token being typed (unquoted); '' when the line ends in whitespace. */
  current: string;
  /** Index in the line where the current token starts (including any opening quote). */
  currentStart: number;
}

/**
 * Splits a prompt line into shell-like tokens: whitespace-separated, with '…' and "…"
 * quoting and backslash escapes outside single quotes. An unterminated quote just runs
 * to the end of the line (the user may still be typing).
 */
export function tokenizeLine(line: string): TokenizedLine {
  const tokens: string[] = [];
  let current = '';
  let inToken = false;
  let start = 0;
  let quote: '"' | "'" | null = null;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) {
      if (ch === quote) quote = null;
      else if (ch === '\\' && quote === '"' && i + 1 < line.length) current += line[++i];
      else current += ch;
      continue;
    }
    if (/\s/.test(ch)) {
      if (inToken) {
        tokens.push(current);
        current = '';
        inToken = false;
      }
      continue;
    }
    if (!inToken) {
      inToken = true;
      start = i;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '\\' && i + 1 < line.length) current += line[++i];
    else current += ch;
  }
  return { tokens, current: inToken ? current : '', currentStart: inToken ? start : line.length };
}

/** All tokens of a complete line (for running it). */
export function splitLine(line: string): string[] {
  const { tokens, current } = tokenizeLine(line);
  return current || /["']$/.test(line.trimEnd()) ? [...tokens, current] : tokens;
}

/** Quotes a completion for insertion at the prompt if it contains spaces or quotes. */
export function quoteForPrompt(text: string): string {
  return /[\s"'\\]/.test(text) ? `"${text.replace(/["\\]/g, '\\$&')}"` : text;
}
