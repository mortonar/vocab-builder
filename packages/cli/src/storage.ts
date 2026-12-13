import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';

import { parseVocabData, serializeVocabData, type VocabData, type VocabStorage } from '@vocab-builder/core';

export class StorageError extends Error {
  name = 'StorageError';
}

/**
 * Keeps the word list in a JSON file using core's shared `{ state, version }` format
 * (the same one the app stores). Writes are atomic: a temp file in the same directory
 * is renamed over the old one, so a crash mid-write can't leave a truncated list.
 */
export class FileVocabStorage implements VocabStorage {
  readonly path: string;

  constructor(path: string) {
    this.path = path;
  }

  async load(): Promise<VocabData | null> {
    let text: string;
    try {
      text = await readFile(this.path, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw new StorageError(`Couldn't read ${this.path}: ${(error as Error).message}`);
    }
    try {
      return parseVocabData(text);
    } catch (error) {
      // Never fall back to an empty list here: the next save would overwrite the user's data.
      throw new StorageError(`Couldn't load your word list from ${this.path}: ${(error as Error).message}`);
    }
  }

  async save(data: VocabData): Promise<void> {
    const dir = dirname(this.path);
    await mkdir(dir, { recursive: true });
    const temp = join(dir, `.${basename(this.path)}.${process.pid}.${Date.now()}.tmp`);
    try {
      await writeFile(temp, serializeVocabData(data, 2) + '\n', { encoding: 'utf8', flush: true });
      await rename(temp, this.path);
    } catch (error) {
      await rm(temp, { force: true }).catch(() => {});
      throw new StorageError(`Couldn't save your word list to ${this.path}: ${(error as Error).message}`);
    }
  }
}
