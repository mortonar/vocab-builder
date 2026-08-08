import { test, expect, type Page } from '@playwright/test';

const MOCK_WORD = 'serendipity';
const MOCK_PART_OF_SPEECH = 'noun';
const MOCK_DEFINITION = 'The occurrence of events by chance in a happy or beneficial way.';

async function mockDictionaryApi(page: Page) {
  await page.route('https://api.dictionaryapi.dev/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        {
          word: MOCK_WORD,
          meanings: [
            {
              partOfSpeech: MOCK_PART_OF_SPEECH,
              definitions: [{ definition: MOCK_DEFINITION }],
            },
          ],
        },
      ]),
    }),
  );
}

async function lookUp(page: Page, word: string) {
  await page.goto('/dictionary');
  await page.getByPlaceholder('Look up a word').fill(word);
  await page.getByText('Look up', { exact: true }).click();
}

async function addLookedUpWord(page: Page, word: string) {
  await mockDictionaryApi(page);
  await lookUp(page, word);
  await page.getByText('+ Add to my words', { exact: true }).click();
  await expect(page.getByText('Added to your word list.')).toBeVisible();
}

test.describe('Dictionary lookup', () => {
  test('looks up a word and shows its definition', async ({ page }) => {
    await mockDictionaryApi(page);
    await lookUp(page, MOCK_WORD);

    // Assert on the definition/part-of-speech rather than the word itself,
    // since the typeahead suggestion dropdown can also render the bare word.
    await expect(page.getByText(MOCK_PART_OF_SPEECH, { exact: true })).toBeVisible();
    await expect(page.getByText(MOCK_DEFINITION)).toBeVisible();
    await expect(page.getByText('+ Add to my words', { exact: true })).toBeVisible();
  });

  test('shows a not-found message and a manual-entry fallback for unknown words', async ({ page }) => {
    await page.route('https://api.dictionaryapi.dev/**', (route) => route.fulfill({ status: 404 }));
    await lookUp(page, 'zzzznonword');

    await expect(page.getByText('No dictionary definition found for "zzzznonword".')).toBeVisible();
    await expect(page.getByPlaceholder('Your definition')).toBeVisible();
  });

  test('shows the most recently requested word even if an earlier lookup resolves later', async ({ page }) => {
    const entries: Record<string, { partOfSpeech: string; definition: string; delayMs: number }> = {
      aardvark: { partOfSpeech: 'noun', definition: 'A burrowing African mammal.', delayMs: 1000 },
      bumblebee: { partOfSpeech: 'noun', definition: 'A large hairy bee.', delayMs: 0 },
    };

    await page.route('https://api.dictionaryapi.dev/**', async (route) => {
      const requestedWord = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop() ?? '');
      const entry = entries[requestedWord];
      if (!entry) return route.fulfill({ status: 404 });
      await new Promise((resolve) => setTimeout(resolve, entry.delayMs));
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { word: requestedWord, meanings: [{ partOfSpeech: entry.partOfSpeech, definitions: [{ definition: entry.definition }] }] },
        ]),
      });
    });

    await page.goto('/dictionary');
    // Start a slow lookup, then start a faster one before the first resolves.
    await page.getByPlaceholder('Look up a word').fill('aardvark');
    await page.getByText('Look up', { exact: true }).click();
    await page.getByPlaceholder('Look up a word').fill('bumblebee');
    await page.getByText('Look up', { exact: true }).click();

    // Give the slow, stale "aardvark" response time to arrive after "bumblebee"'s.
    await page.waitForTimeout(1200);

    await expect(page.getByText('A large hairy bee.')).toBeVisible();
    await expect(page.getByText('A burrowing African mammal.')).not.toBeVisible();
  });
});

test.describe('Clearing search input', () => {
  test('clears the word-list search field via the clear button', async ({ page }) => {
    await page.goto('/');
    await page.getByPlaceholder('Search your words').fill('ephem');
    await expect(page.getByText('ubiquitous', { exact: true })).not.toBeVisible();

    await page.getByLabel('Clear').click();
    await expect(page.getByPlaceholder('Search your words')).toHaveValue('');
    await expect(page.getByText('ubiquitous', { exact: true })).toBeVisible();
  });

  test('clears the dictionary lookup field via the clear button', async ({ page }) => {
    await page.goto('/dictionary');
    await page.getByPlaceholder('Look up a word').fill('example');
    await expect(page.getByPlaceholder('Look up a word')).toHaveValue('example');

    await page.getByLabel('Clear').click();
    await expect(page.getByPlaceholder('Look up a word')).toHaveValue('');
  });
});

test.describe('Adding words', () => {
  test('adds a looked-up word to the word list', async ({ page }) => {
    await addLookedUpWord(page, MOCK_WORD);

    await page.goto('/');
    await expect(page.getByText(MOCK_WORD, { exact: true })).toBeVisible();
  });

  test('added words remain after a page reload', async ({ page }) => {
    await addLookedUpWord(page, MOCK_WORD);

    await page.goto('/');
    await expect(page.getByText(MOCK_WORD, { exact: true })).toBeVisible();

    await page.reload();
    await expect(page.getByText(MOCK_WORD, { exact: true })).toBeVisible();
  });
});

test.describe('Deleting words', () => {
  test('deletes a word from the list', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('ephemeral', { exact: true })).toBeVisible();

    await page.getByText('ephemeral', { exact: true }).click();
    await expect(page.getByText('Delete word', { exact: true })).toBeVisible();

    await page.getByText('Delete word', { exact: true }).click();
    await expect(page.getByText('Delete this word?', { exact: true })).toBeVisible();
    await page.getByText('Delete', { exact: true }).click();

    await expect(page.getByPlaceholder('Search your words')).toBeVisible();
    await expect(page.getByText('ephemeral', { exact: true })).not.toBeVisible();
  });
});
