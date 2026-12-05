import { test, expect, type Page } from '@playwright/test';

// The store always seeds these two words for a fresh (empty-localStorage) session.
const SEED_DEFINITIONS: Record<string, string> = {
  ephemeral: 'Lasting for a very short time.',
  ubiquitous: 'Present, appearing, or found everywhere.',
};

const WORD_BANK: { word: string; partOfSpeech: string; definition: string }[] = [
  { word: 'mellifluous', partOfSpeech: 'adjective', definition: 'Sweet or musical; pleasant to hear.' },
  { word: 'quixotic', partOfSpeech: 'adjective', definition: 'Extremely idealistic and unrealistic.' },
  { word: 'laconic', partOfSpeech: 'adjective', definition: 'Using very few words.' },
  { word: 'gregarious', partOfSpeech: 'adjective', definition: 'Fond of company; sociable.' },
];

// Long enough to be clamped if the quiz ever truncates definitions again.
const LONG_ENTRY = {
  word: 'perspicacious',
  partOfSpeech: 'adjective',
  definition:
    'Having a ready insight into and understanding of things; able to notice and grasp subtle details, ' +
    'hidden motives, or underlying connections that most other people would overlook, especially in ' +
    'complicated, ambiguous, or fast-moving situations where careful judgment is required to see clearly.',
};

async function mockDictionaryApi(page: Page) {
  await page.route('https://freedictionaryapi.com/**', (route) => {
    const url = new URL(route.request().url());
    const requestedWord = decodeURIComponent(url.pathname.split('/').pop() ?? '');
    const entry = [...WORD_BANK, LONG_ENTRY].find((item) => item.word === requestedWord);
    if (!entry) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ word: requestedWord, entries: [] }),
      });
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        word: entry.word,
        entries: [{ partOfSpeech: entry.partOfSpeech, senses: [{ definition: entry.definition }] }],
      }),
    });
  });
}

async function addWord(page: Page, word: string) {
  await page.goto('/dictionary');
  await page.getByPlaceholder('Look up a word').fill(word);
  await page.getByText('Look up', { exact: true }).click();
  await page.getByText('+ Add to my words', { exact: true }).click();
  await expect(page.getByText('Added to your word list.')).toBeVisible();
}

async function startQuiz(page: Page) {
  await page.goto('/quiz');
  await page.getByText('Start quiz', { exact: true }).click();
}

/** Matches every currently-visible chip in the words column against its known definition. */
async function playVisibleBatch(page: Page, definitions: Record<string, string>) {
  const wordsColumn = page.getByTestId('quiz-words-column');
  const definitionsColumn = page.getByTestId('quiz-definitions-column');
  for (const [word, definition] of Object.entries(definitions)) {
    const wordChip = wordsColumn.getByText(word, { exact: true });
    if ((await wordChip.count()) === 0) continue;
    await wordChip.click();
    await definitionsColumn.getByText(definition, { exact: true }).click();
  }
}

/** Drives the quiz to completion by correctly matching every word, regardless of batching. */
async function completeQuiz(page: Page, definitions: Record<string, string>) {
  for (let i = 0; i < Object.keys(definitions).length + 1; i++) {
    if (await page.getByText('Quiz complete', { exact: true }).isVisible()) return;
    await playVisibleBatch(page, definitions);
  }
  await expect(page.getByText('Quiz complete', { exact: true })).toBeVisible();
}

test.describe('Quiz setup', () => {
  test('prompts to add more words when there are fewer than two', async ({ page }) => {
    // Delete one of the two seeded words, leaving only one.
    await page.goto('/');
    await page.getByText('ephemeral', { exact: true }).click();
    await page.getByText('Delete word', { exact: true }).click();
    await expect(page.getByText('ephemeral', { exact: true })).not.toBeVisible();

    await page.goto('/quiz');
    await expect(page.getByText('Not enough words yet', { exact: true })).toBeVisible();
    await expect(page.getByText('Start quiz', { exact: true })).not.toBeVisible();
  });

  test('offers to start a quiz once there are enough words', async ({ page }) => {
    await page.goto('/quiz');
    await expect(page.getByText('Match all 2 of your words to their definitions.')).toBeVisible();
    await expect(page.getByText('Start quiz', { exact: true })).toBeVisible();
  });
});

test.describe('Taking a quiz', () => {
  test('matches all words to their definitions and shows a perfect result', async ({ page }) => {
    await startQuiz(page);
    await completeQuiz(page, SEED_DEFINITIONS);

    await expect(page.getByText('2 / 2 correct', { exact: true })).toBeVisible();
    await expect(page.getByText('ephemeral', { exact: true })).toBeVisible();
    await expect(page.getByText('ubiquitous', { exact: true })).toBeVisible();
    await expect(page.getByText('Missed', { exact: true })).not.toBeVisible();
  });

  test('presents words in batches and completes across multiple batches', async ({ page }) => {
    await mockDictionaryApi(page);
    for (const entry of WORD_BANK) {
      await addWord(page, entry.word);
    }
    const allDefinitions = {
      ...SEED_DEFINITIONS,
      ...Object.fromEntries(WORD_BANK.map((entry) => [entry.word, entry.definition])),
    };

    await startQuiz(page);
    await expect(page.getByText('Batch 1 of 2', { exact: true })).toBeVisible();

    await completeQuiz(page, allDefinitions);
    await expect(page.getByText('6 / 6 correct', { exact: true })).toBeVisible();
  });

  test('records a mismatch and reflects it in the final score', async ({ page }) => {
    await startQuiz(page);

    // Deliberately mismatch "ephemeral" with the wrong definition first.
    await page.getByTestId('quiz-words-column').getByText('ephemeral', { exact: true }).click();
    await page
      .getByTestId('quiz-definitions-column')
      .getByText(SEED_DEFINITIONS.ubiquitous, { exact: true })
      .click();
    await expect(page.getByText('Not a match — try again.', { exact: true })).toBeVisible();

    // Now match everything correctly.
    await completeQuiz(page, SEED_DEFINITIONS);

    await expect(page.getByText('1 / 2 correct', { exact: true })).toBeVisible();
    const ephemeralRow = page.getByText('ephemeral', { exact: true }).locator('..');
    await expect(ephemeralRow.getByText('Missed', { exact: true })).toBeVisible();
    const ubiquitousRow = page.getByText('ubiquitous', { exact: true }).locator('..');
    await expect(ubiquitousRow.getByText('Correct', { exact: true })).toBeVisible();
  });

  test('records quiz results on each word\'s detail screen', async ({ page }) => {
    await startQuiz(page);
    await completeQuiz(page, SEED_DEFINITIONS);
    await page.getByText('Done', { exact: true }).click();

    await page.getByText('ephemeral', { exact: true }).click();
    await expect(page.getByText('Answered correctly 1/1 times in quizzes', { exact: true })).toBeVisible();
  });

  test('shows long definitions in full without truncation', async ({ page }) => {
    await mockDictionaryApi(page);
    await addWord(page, LONG_ENTRY.word);
    await startQuiz(page);

    const definitionText = page
      .getByTestId('quiz-definitions-column')
      .getByText(LONG_ENTRY.definition, { exact: true });
    await expect(definitionText).toBeVisible();
    const isClipped = await definitionText.evaluate(
      (el) => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1,
    );
    expect(isClipped).toBe(false);

    await completeQuiz(page, { ...SEED_DEFINITIONS, [LONG_ENTRY.word]: LONG_ENTRY.definition });
    await expect(page.getByText('3 / 3 correct', { exact: true })).toBeVisible();
  });
});
