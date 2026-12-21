import { readFileSync } from 'node:fs';
import path from 'node:path';

import { expect, test, type Page, type TestInfo } from '@playwright/test';

/**
 * Captures the README screenshots of the web build. Every input is fixed so the images only
 * change when the UI does: the word list comes from screenshots/sample-words.json, dictionary
 * lookups are mocked, and the clock and Math.random are pinned.
 */

const REPO_ROOT = path.resolve(__dirname, '../../..');
const OUT_DIR = path.join(REPO_ROOT, 'screenshots/out/web');
const SAMPLE_DATA = readFileSync(path.join(REPO_ROOT, 'screenshots/sample-words.json'), 'utf8');
const STORAGE_KEY = 'vocab-builder/words';

interface SampleWord {
  word: string;
  definition: string;
}
const SAMPLE_WORDS = Object.values(
  (JSON.parse(SAMPLE_DATA) as { state: { words: Record<string, SampleWord> } }).state.words,
);
const DEFINITIONS = Object.fromEntries(SAMPLE_WORDS.map((entry) => [entry.word, entry.definition]));

/** A word that isn't in the sample list, so the Dictionary screen offers to add it. */
const LOOKUP_RESPONSE = {
  word: 'halcyon',
  entries: [
    {
      partOfSpeech: 'adjective',
      pronunciations: [{ type: 'ipa', text: '/ˈhæl.si.ən/' }],
      senses: [
        {
          definition: 'Calm and peaceful; idyllically happy and prosperous.',
          examples: ['The halcyon days of summer.'],
          synonyms: ['serene', 'tranquil', 'golden'],
        },
        { definition: 'Of or relating to the kingfisher.' },
      ],
    },
    {
      partOfSpeech: 'noun',
      senses: [{ definition: 'A mythical bird said to calm the sea at the winter solstice.' }],
    },
  ],
};

async function prepare(page: Page) {
  await page.clock.setFixedTime(new Date('2026-12-01T12:00:00Z'));
  await page.addInitScript(
    ({ key, data }) => {
      // Seeded PRNG (mulberry32) so quiz order is the same on every run.
      let seed = 42;
      Math.random = () => {
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
      // Load the sample list once; later navigations keep whatever the app saved since.
      if (localStorage.getItem(key) === null) localStorage.setItem(key, data);
    },
    { key: STORAGE_KEY, data: SAMPLE_DATA },
  );
  await page.route('https://freedictionaryapi.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(LOOKUP_RESPONSE) }),
  );
}

async function snap(page: Page, testInfo: TestInfo, name: string) {
  // Let layout and web fonts settle before capturing.
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: path.join(OUT_DIR, `${testInfo.project.name}-${name}.png`),
    animations: 'disabled',
    caret: 'hide',
  });
}

/** Matches every visible word in the current batch, getting `missWord` wrong once first. */
async function playBatch(page: Page, missWord?: string) {
  const wordsColumn = page.getByTestId('quiz-words-column');
  const definitionsColumn = page.getByTestId('quiz-definitions-column');
  // Play the word to miss first, while the batch still has other definitions to pick wrongly.
  const order = Object.entries(DEFINITIONS).sort(([a], [b]) => Number(b === missWord) - Number(a === missWord));
  for (const [word, definition] of order) {
    const chip = wordsColumn.getByText(word, { exact: true });
    if ((await chip.count()) === 0) continue;
    if (word === missWord) {
      for (const other of Object.values(DEFINITIONS)) {
        const wrongChip = definitionsColumn.getByText(other, { exact: true });
        if (other === definition || (await wrongChip.count()) === 0) continue;
        await chip.click();
        await wrongChip.click();
        break;
      }
    }
    await chip.click();
    await definitionsColumn.getByText(definition, { exact: true }).click();
  }
}

test.beforeEach(async ({ page }) => {
  await prepare(page);
});

test('word list', async ({ page }, testInfo) => {
  await page.goto('/');
  await expect(page.getByText('serendipity', { exact: true })).toBeVisible();
  await snap(page, testInfo, 'word-list');
});

test('word list, dark mode', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'Dark mode is captured on the phone layout only.');
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await expect(page.getByText('serendipity', { exact: true })).toBeVisible();
  await snap(page, testInfo, 'word-list-dark');
});

test('word detail', async ({ page }, testInfo) => {
  await page.goto('/');
  await page.getByText('laconic', { exact: true }).click();
  await expect(page.getByTestId('word-detail-screen').getByText('Think Spartans (Laconia).')).toBeVisible();
  await snap(page, testInfo, 'word-detail');
});

test('dictionary lookup', async ({ page }, testInfo) => {
  await page.goto('/dictionary');
  const input = page.getByPlaceholder('Look up a word');
  await input.fill('halcyon');
  // Wait for the debounced suggestions to open, so looking up reliably closes them.
  const suggestion = page.getByText('halcyonic', { exact: true });
  await expect(suggestion).toBeVisible();
  await page.getByText('Look up', { exact: true }).click();
  await expect(page.getByText('+ Add to my words', { exact: true })).toBeVisible();
  await expect(suggestion).toBeHidden();
  await snap(page, testInfo, 'dictionary');
});

test('quiz', async ({ page }, testInfo) => {
  await page.goto('/quiz');
  await page.getByText('Start quiz', { exact: true }).click();
  await expect(page.getByTestId('quiz-words-column')).toBeVisible();

  // Match one pair so the screenshot shows a quiz in progress.
  const firstWord = (await page.getByTestId('quiz-words-column').getByText(/\w+/).first().textContent())!.trim();
  await page.getByTestId('quiz-words-column').getByText(firstWord, { exact: true }).click();
  await page.getByTestId('quiz-definitions-column').getByText(DEFINITIONS[firstWord], { exact: true }).click();
  await snap(page, testInfo, 'quiz');

  for (let batch = 0; batch < 3; batch++) {
    if (await page.getByText('Quiz complete', { exact: true }).isVisible()) break;
    await playBatch(page, 'quixotic');
  }
  await expect(page.getByText('Quiz complete', { exact: true })).toBeVisible();
  await snap(page, testInfo, 'quiz-results');
});
