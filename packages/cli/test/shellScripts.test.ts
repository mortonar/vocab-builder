import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { chmod, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import { promisify } from 'node:util';

import { BASH_SCRIPT, ZSH_SCRIPT } from '../src/shellScripts.ts';

const run = promisify(execFile);
const dir = await mkdtemp(join(tmpdir(), 'vocab-shell-test-'));
after(() => rm(dir, { recursive: true, force: true }));

async function has(shell: string) {
  try {
    await run(shell, ['-c', 'exit 0']);
    return true;
  } catch {
    return false;
  }
}

// A stand-in `vocab` that records how it was called and answers like __complete would.
const fakeVocab = join(dir, 'vocab');
await writeFile(
  fakeVocab,
  `#!/bin/sh\nprintf '%s\\n' "$@" > "${dir}/args"\nprintf 'strife\\nstringent\\n'\n`,
);
await chmod(fakeVocab, 0o755);

describe('bash completion script', { skip: !(await has('bash')) && 'bash not installed' }, () => {
  it('asks `vocab __complete` with the words so far and fills COMPREPLY', async () => {
    const script = `
      export PATH="${dir}:$PATH"
      ${BASH_SCRIPT}
      COMP_WORDS=(vocab show stri); COMP_CWORD=2
      _vocab
      printf '%s|' "\${COMPREPLY[@]}"
    `;
    const { stdout } = await run('bash', ['-c', script]);
    assert.equal(stdout, 'strife|stringent|');
    const { stdout: args } = await run('cat', [join(dir, 'args')]);
    assert.equal(args, '__complete\n--\nshow\nstri\n');
  });

  it('passes an empty current word when completing after a space', async () => {
    const script = `
      export PATH="${dir}:$PATH"
      ${BASH_SCRIPT}
      COMP_WORDS=(vocab ""); COMP_CWORD=1
      _vocab
    `;
    await run('bash', ['-c', script]);
    const { stdout: args } = await run('cat', [join(dir, 'args')]);
    assert.equal(args, '__complete\n--\n\n');
  });
});

describe('bash completion script: file names', { skip: !(await has('bash')) && 'bash not installed' }, () => {
  it('falls back to file completion when vocab answers with the files marker', async () => {
    const filesDir = await mkdtemp(join(tmpdir(), 'vocab-files-'));
    const fakeBin = join(filesDir, 'bin');
    await mkdir(fakeBin);
    await writeFile(join(fakeBin, 'vocab'), "#!/bin/sh\nprintf '__files__\\n'\n");
    await chmod(join(fakeBin, 'vocab'), 0o755);
    await writeFile(join(filesDir, 'backup.json'), '');
    try {
      const script = `
        export PATH="${fakeBin}:$PATH"; cd "${filesDir}"
        ${BASH_SCRIPT}
        COMP_WORDS=(vocab import back); COMP_CWORD=2
        _vocab
        printf '%s|' "\${COMPREPLY[@]}"
      `;
      assert.equal((await run('bash', ['-c', script])).stdout, 'backup.json|');
    } finally {
      await rm(filesDir, { recursive: true, force: true });
    }
  });
});

describe('zsh completion script', { skip: !(await has('zsh')) && 'zsh not installed' }, () => {
  it('parses and registers with compdef', async () => {
    const script = `autoload -Uz compinit && compinit -u -D; ${ZSH_SCRIPT}; print -r -- \${_comps[vocab]}`;
    const { stdout } = await run('zsh', ['-f', '-c', script]);
    assert.equal(stdout.trim(), '_vocab');
  });
});
