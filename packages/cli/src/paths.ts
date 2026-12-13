import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

/**
 * Where the word list lives, in priority order: `--data <path>`, `$VOCAB_DATA`,
 * `$XDG_DATA_HOME/vocab-builder/words.json`, `~/.local/share/vocab-builder/words.json`.
 * The XDG default is used on macOS too, so the file is in the same place on both.
 */
export function resolveDataPath(options: { flag?: string; env: NodeJS.ProcessEnv; home?: string; cwd?: string }): string {
  const cwd = options.cwd ?? process.cwd();
  if (options.flag) return resolve(cwd, options.flag);
  if (options.env.VOCAB_DATA) return resolve(cwd, options.env.VOCAB_DATA);
  const xdg = options.env.XDG_DATA_HOME;
  const base = xdg && xdg.startsWith('/') ? xdg : join(options.home ?? homedir(), '.local', 'share');
  return join(base, 'vocab-builder', 'words.json');
}
