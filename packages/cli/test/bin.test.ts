import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

// Runs the compiled `vocab` binary (dist/), which loads @vocab-builder/core's compiled
// dist/ through its "node" export condition: the path real installs use.
const bin = fileURLToPath(new URL('../dist/main.js', import.meta.url));
const run = promisify(execFile);
const dir = await mkdtemp(join(tmpdir(), 'vocab-bin-test-'));
after(() => rm(dir, { recursive: true, force: true }));

async function vocab(...args: string[]) {
  try {
    const { stdout, stderr } = await run(process.execPath, [bin, ...args], {
      env: { ...process.env, VOCAB_DATA: join(dir, 'words.json'), NO_COLOR: '1' },
    });
    return { code: 0, stdout, stderr };
  } catch (error) {
    const failed = error as { code: number; stdout: string; stderr: string };
    return { code: failed.code, stdout: failed.stdout, stderr: failed.stderr };
  }
}

describe('compiled vocab binary', { skip: !existsSync(bin) && 'run `npm run build` first' }, () => {
  it('adds and lists words, with prefix commands and exit codes', async () => {
    assert.equal((await vocab('a', 'ephemeral', '-d', 'Lasting a short time.')).code, 0);
    const list = await vocab('li');
    assert.equal(list.code, 0);
    assert.match(list.stdout, /^ephemeral {2}Lasting a short time\.\n1 word\n$/);
    const ambiguous = await vocab('l');
    assert.equal(ambiguous.code, 2);
    assert.match(ambiguous.stderr, /ambiguous: list, lookup/);
  });

  it('prints its version', async () => {
    assert.match((await vocab('--version')).stdout, /^\d+\.\d+\.\d+\n$/);
  });
});
