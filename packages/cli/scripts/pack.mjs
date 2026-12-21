#!/usr/bin/env node
// Builds the installable CLI tarball: `node packages/cli/scripts/pack.mjs [outDir]`
// (run `npm run build` first). @vocab-builder/core isn't published to npm, so it's
// bundled inside the tarball (bundleDependencies): `npm install -g <tarball>` then
// never asks the registry for it, and can't pick up a same-named package from there.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const cliDir = fileURLToPath(new URL('..', import.meta.url));
const coreDir = resolve(cliDir, '../core');
const repoDir = resolve(cliDir, '../..');
const outDir = resolve(process.argv[2] ?? join(repoDir, 'dist-cli'));

for (const dir of [join(cliDir, 'dist'), join(coreDir, 'dist')]) {
  if (!existsSync(dir)) {
    console.error(`Missing ${dir}: run \`npm run build\` first.`);
    process.exit(1);
  }
}

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const writeJson = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + '\n');
const cliPkg = readJson(join(cliDir, 'package.json'));
const corePkg = readJson(join(coreDir, 'package.json'));

const stage = mkdtempSync(join(tmpdir(), 'vocab-cli-pack-'));
try {
  // The CLI: compiled code plus a trimmed package.json.
  cpSync(join(cliDir, 'dist'), join(stage, 'dist'), { recursive: true });
  cpSync(join(repoDir, 'LICENSE'), join(stage, 'LICENSE'));
  writeJson(join(stage, 'package.json'), {
    name: cliPkg.name,
    version: cliPkg.version,
    description: cliPkg.description,
    license: cliPkg.license,
    repository: { type: 'git', url: 'git+https://github.com/mortonar/vocab-builder.git', directory: 'packages/cli' },
    type: 'module',
    bin: cliPkg.bin,
    engines: cliPkg.engines,
    files: ['dist'],
    dependencies: { [corePkg.name]: corePkg.version },
    bundleDependencies: [corePkg.name],
  });
  writeFileSync(
    join(stage, 'README.md'),
    `# vocab\n\nVocab Builder on the command line. See https://github.com/mortonar/vocab-builder#command-line-app-vocab\n`,
  );

  // Core, bundled: Node only uses its compiled dist/ and the word list.
  const bundled = join(stage, 'node_modules', ...corePkg.name.split('/'));
  mkdirSync(bundled, { recursive: true });
  cpSync(join(coreDir, 'dist'), join(bundled, 'dist'), { recursive: true });
  cpSync(join(coreDir, 'data', 'englishWords.json'), join(bundled, 'data', 'englishWords.json'));
  cpSync(join(repoDir, 'LICENSE'), join(bundled, 'LICENSE'));
  writeJson(join(bundled, 'package.json'), {
    name: corePkg.name,
    version: corePkg.version,
    description: corePkg.description,
    license: corePkg.license,
    type: 'module',
    exports: {
      '.': { types: './dist/index.d.ts', default: './dist/index.js' },
      './data/englishWords.json': './data/englishWords.json',
    },
  });

  mkdirSync(outDir, { recursive: true });
  const output = execFileSync('npm', ['pack', '--pack-destination', outDir, '--json'], {
    cwd: stage,
    encoding: 'utf8',
    env: { ...process.env, npm_config_update_notifier: 'false' },
  });
  const [{ filename, size, entryCount }] = JSON.parse(output);
  console.log(`${join(outDir, filename)} (${(size / 1e6).toFixed(1)} MB, ${entryCount} files)`);
} finally {
  rmSync(stage, { recursive: true, force: true });
}
