import { test, expect, type Page } from '@playwright/test';

const MOCK_WORD = 'serendipity';
const MOCK_PART_OF_SPEECH = 'noun';
const MOCK_DEFINITION = 'The occurrence of events by chance in a happy or beneficial way.';

async function mockDictionaryApi(page: Page) {
  await page.route('https://freedictionaryapi.com/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        word: MOCK_WORD,
        entries: [
          {
            partOfSpeech: MOCK_PART_OF_SPEECH,
            senses: [{ definition: MOCK_DEFINITION }],
          },
        ],
      }),
    }),
  );
}

async function lookUp(page: Page, word: string) {
  await page.goto('/');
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
    // Unlike some dictionary APIs, an unknown word here is a 200 with an empty
    // entries array, not a 404 — this test locks in that we handle that shape.
    await page.route('https://freedictionaryapi.com/**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ word: 'zzzznonword', entries: [] }),
      }),
    );
    await lookUp(page, 'zzzznonword');

    await expect(page.getByText('No dictionary definition found for "zzzznonword".')).toBeVisible();
    await expect(page.getByPlaceholder('Your definition')).toBeVisible();
  });

  test('shows the most recently requested word even if an earlier lookup resolves later', async ({ page }) => {
    const entries: Record<string, { partOfSpeech: string; definition: string; delayMs: number }> = {
      aardvark: { partOfSpeech: 'noun', definition: 'A burrowing African mammal.', delayMs: 1000 },
      bumblebee: { partOfSpeech: 'noun', definition: 'A large hairy bee.', delayMs: 0 },
    };

    await page.route('https://freedictionaryapi.com/**', async (route) => {
      const requestedWord = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop() ?? '');
      const entry = entries[requestedWord];
      if (!entry) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ word: requestedWord, entries: [] }),
        });
      }
      await new Promise((resolve) => setTimeout(resolve, entry.delayMs));
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          word: requestedWord,
          entries: [{ partOfSpeech: entry.partOfSpeech, senses: [{ definition: entry.definition }] }],
        }),
      });
    });

    await page.goto('/');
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

  test('clears the previous word\'s "added" state and detail link once you start a new search', async ({ page }) => {
    await mockDictionaryApi(page);
    await lookUp(page, MOCK_WORD);
    await page.getByText('+ Add to my words', { exact: true }).click();
    await expect(page.getByText('View word details →', { exact: true })).toBeVisible();

    await page.getByPlaceholder('Look up a word').fill('something else');

    await expect(page.getByText('View word details →', { exact: true })).not.toBeVisible();
    await expect(page.getByText('Added to your word list.', { exact: true })).not.toBeVisible();
  });

  test('shows phonetic, example, and synonyms when the dictionary returns them', async ({ page }) => {
    await page.route('https://freedictionaryapi.com/**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          word: 'luminous',
          entries: [
            {
              partOfSpeech: 'adjective',
              pronunciations: [{ type: 'ipa', text: '/ˈluːmɪnəs/' }],
              senses: [
                {
                  definition: 'Full of or shedding light; bright.',
                  examples: ['The luminous dial glowed in the dark.'],
                  synonyms: ['radiant', 'glowing'],
                  antonyms: ['dark'],
                },
                {
                  definition: 'Having an easily understood meaning; clear.',
                },
              ],
            },
          ],
        }),
      }),
    );

    await lookUp(page, 'luminous');

    await expect(page.getByText('/ˈluːmɪnəs/', { exact: true })).toBeVisible();
    await expect(page.getByText('“The luminous dial glowed in the dark.”', { exact: true })).toBeVisible();
    await expect(page.getByText('Synonyms: radiant, glowing', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Play pronunciation')).toBeVisible();
    // The second definition under the same meaning should also render.
    await expect(page.getByText('Having an easily understood meaning; clear.', { exact: true })).toBeVisible();
  });

  test('carries phonetic, example, and synonyms through to the word detail screen', async ({ page }) => {
    await page.route('https://freedictionaryapi.com/**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          word: 'placid',
          entries: [
            {
              partOfSpeech: 'adjective',
              pronunciations: [{ type: 'ipa', text: '/ˈplasɪd/' }],
              senses: [
                {
                  definition: 'Not easily upset or excited.',
                  examples: ['A placid lake at dawn.'],
                  synonyms: ['calm', 'tranquil'],
                  antonyms: ['agitated'],
                },
              ],
            },
          ],
        }),
      }),
    );

    await lookUp(page, 'placid');
    await page.getByText('+ Add to my words', { exact: true }).click();
    await page.getByText('View word details →', { exact: true }).click();

    // The Dictionary screen stays mounted behind the pushed word-detail screen, so
    // scope assertions to the word-detail screen to avoid matching both instances.
    const detail = page.getByTestId('word-detail-screen');
    await expect(detail.getByText('/ˈplasɪd/', { exact: true })).toBeVisible();
    await expect(detail.getByText('“A placid lake at dawn.”', { exact: true })).toBeVisible();
    await expect(detail.getByText('Synonyms: calm, tranquil', { exact: true })).toBeVisible();
    await expect(detail.getByText('Antonyms: agitated', { exact: true })).toBeVisible();
  });
});

const NOVEL_ADJECTIVE_DEFINITION = 'New or unusual in an interesting way.';
const NOVEL_NOUN_DEFINITION = 'A long fictional narrative in prose.';

async function mockNovelApi(page: Page) {
  await page.route('https://freedictionaryapi.com/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        word: 'novel',
        entries: [
          { partOfSpeech: 'adjective', senses: [{ definition: NOVEL_ADJECTIVE_DEFINITION }] },
          { partOfSpeech: 'noun', senses: [{ definition: NOVEL_NOUN_DEFINITION }] },
        ],
      }),
    }),
  );
}

test.describe('Dictionary lookup retry', () => {
  test('recovers automatically when the first request fails but a retry succeeds', async ({ page }) => {
    let attempt = 0;
    await page.route('https://freedictionaryapi.com/**', (route) => {
      attempt += 1;
      if (attempt === 1) {
        return route.abort('failed');
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          word: MOCK_WORD,
          entries: [{ partOfSpeech: MOCK_PART_OF_SPEECH, senses: [{ definition: MOCK_DEFINITION }] }],
        }),
      });
    });

    await lookUp(page, MOCK_WORD);

    await expect(page.getByText(MOCK_DEFINITION)).toBeVisible();
    expect(attempt).toBe(2);
  });

  test('falls back to manual entry if both the request and its retry fail', async ({ page }) => {
    let attempt = 0;
    await page.route('https://freedictionaryapi.com/**', (route) => {
      attempt += 1;
      return route.abort('failed');
    });

    await lookUp(page, MOCK_WORD);

    await expect(
      page.getByText("Couldn't reach the dictionary service — enter a definition manually.", { exact: true }),
    ).toBeVisible();
    await expect(page.getByPlaceholder('Your definition')).toBeVisible();
    expect(attempt).toBe(2);
  });
});

test.describe('Pronunciation (on-device text-to-speech)', () => {
  test('speaks the word aloud with no network dependency and no failure indicator', async ({ page }) => {
    // Headless Chromium on CI runners has no speech voices installed, so speech
    // synthesis always errors there. Run this one locally, where voices exist.
    test.skip(!!process.env.CI, 'no text-to-speech voices on CI runners');
    await mockDictionaryApi(page);
    await lookUp(page, MOCK_WORD);

    const speakButton = page.getByLabel('Play pronunciation', { exact: true });
    await expect(speakButton).toBeVisible();
    await speakButton.click();

    // On-device speech synthesis, so this should never involve a network fetch or
    // flip to the failure state the way the old recorded-audio approach could.
    await expect(speakButton).toBeVisible();
    await expect(page.getByLabel("Couldn't play pronunciation", { exact: true })).not.toBeVisible();
  });

  test('is available even when the dictionary entry has no phonetics/audio data', async ({ page }) => {
    // The old recorded-audio approach only showed a button when the API returned an
    // audio URL. Speaking the word aloud only needs the word text, so it should show
    // regardless — MOCK_WORD's fixture has no phonetic/audio fields at all.
    await mockDictionaryApi(page);
    await lookUp(page, MOCK_WORD);
    await expect(page.getByLabel('Play pronunciation', { exact: true })).toBeVisible();
  });

  test('shows a failure indicator if the on-device speech engine errors', async ({ page }) => {
    // Simulate the speech engine failing, independent of any network condition.
    await page.addInitScript(() => {
      window.speechSynthesis.speak = (utterance: SpeechSynthesisUtterance) => {
        setTimeout(() => utterance.onerror?.(new Event('error') as SpeechSynthesisErrorEvent), 10);
      };
    });

    await mockDictionaryApi(page);
    await lookUp(page, MOCK_WORD);
    await page.getByLabel('Play pronunciation', { exact: true }).click();
    await expect(page.getByLabel("Couldn't play pronunciation", { exact: true })).toBeVisible();
  });
});

test.describe('Choosing a preferred definition', () => {
  test('defaults to the first definition when none is chosen', async ({ page }) => {
    await mockNovelApi(page);
    await lookUp(page, 'novel');
    await page.getByText('+ Add to my words', { exact: true }).click();
    await page.getByText('View word details →', { exact: true }).click();

    const detail = page.getByTestId('word-detail-screen');
    await expect(detail.getByText(NOVEL_ADJECTIVE_DEFINITION, { exact: true })).toBeVisible();
  });

  test('saves the chosen definition when a different one is selected', async ({ page }) => {
    await mockNovelApi(page);
    await lookUp(page, 'novel');
    await page.getByText(NOVEL_NOUN_DEFINITION, { exact: true }).click();
    await page.getByText('+ Add to my words', { exact: true }).click();
    await page.getByText('View word details →', { exact: true }).click();

    const detail = page.getByTestId('word-detail-screen');
    await expect(detail.getByText(NOVEL_NOUN_DEFINITION, { exact: true })).toBeVisible();
  });

  test('shows all definitions on the word detail screen with the chosen one marked', async ({ page }) => {
    await mockNovelApi(page);
    await lookUp(page, 'novel');
    await page.getByText(NOVEL_NOUN_DEFINITION, { exact: true }).click();
    await page.getByText('+ Add to my words', { exact: true }).click();
    await page.getByText('View word details →', { exact: true }).click();

    const allDefinitions = page.getByTestId('all-definitions');
    await expect(allDefinitions.getByText(NOVEL_ADJECTIVE_DEFINITION, { exact: true })).toBeVisible();
    await expect(
      allDefinitions.getByText(`${NOVEL_NOUN_DEFINITION} · Preferred`, { exact: true }),
    ).toBeVisible();
  });
});

test.describe('Clearing search input', () => {
  test('clears the word-list search field via the clear button', async ({ page }) => {
    await page.goto('/words');
    await page.getByPlaceholder('Search your words').fill('ephem');
    await expect(page.getByText('ubiquitous', { exact: true })).not.toBeVisible();

    await page.getByLabel('Clear').click();
    await expect(page.getByPlaceholder('Search your words')).toHaveValue('');
    await expect(page.getByText('ubiquitous', { exact: true })).toBeVisible();
  });

  test('focuses the word-list search field after clearing, ready to type the next search', async ({ page }) => {
    await page.goto('/words');
    const field = page.getByPlaceholder('Search your words');
    await field.fill('ephem');
    await field.blur();
    await expect(field).not.toBeFocused();

    await page.getByLabel('Clear').click();
    await expect(field).toBeFocused();
    await page.keyboard.type('ubi');
    await expect(field).toHaveValue('ubi');
  });

  test('clears the dictionary lookup field via the clear button', async ({ page }) => {
    await page.goto('/');
    await page.getByPlaceholder('Look up a word').fill('example');
    await expect(page.getByPlaceholder('Look up a word')).toHaveValue('example');

    await page.getByLabel('Clear').click();
    await expect(page.getByPlaceholder('Look up a word')).toHaveValue('');
  });

  test('focuses the dictionary lookup field after clearing, ready to type the next word', async ({ page }) => {
    await page.goto('/');
    const field = page.getByPlaceholder('Look up a word');
    await field.fill(MOCK_WORD);
    await field.press('Enter');
    // Searching closes the keyboard by taking focus off the field.
    await expect(field).not.toBeFocused();

    await page.getByLabel('Clear').click();
    await expect(field).toBeFocused();
    await page.keyboard.type('next');
    await expect(field).toHaveValue('next');
  });
});

test.describe('Adding words', () => {
  test('adds a looked-up word to the word list', async ({ page }) => {
    await addLookedUpWord(page, MOCK_WORD);

    await page.goto('/words');
    await expect(page.getByText(MOCK_WORD, { exact: true })).toBeVisible();
  });

  test('added words remain after a page reload', async ({ page }) => {
    await addLookedUpWord(page, MOCK_WORD);

    await page.goto('/words');
    await expect(page.getByText(MOCK_WORD, { exact: true })).toBeVisible();

    await page.reload();
    await expect(page.getByText(MOCK_WORD, { exact: true })).toBeVisible();
  });

  test('looking up a word already in the list says so and offers no add button', async ({ page }) => {
    await addLookedUpWord(page, MOCK_WORD);

    // A fresh lookup (new page load, so no leftover "added" state).
    await lookUp(page, MOCK_WORD);
    await expect(page.getByText(MOCK_DEFINITION)).toBeVisible();
    await expect(page.getByText('Already in your word list.', { exact: true })).toBeVisible();
    await expect(page.getByText('+ Add to my words', { exact: true })).not.toBeVisible();

    await page.getByText('View saved word →', { exact: true }).click();
    await expect(page).toHaveURL(/\/word\//);
  });

  test('flags a saved word regardless of how it was typed', async ({ page }) => {
    await addLookedUpWord(page, MOCK_WORD);

    await lookUp(page, MOCK_WORD.toUpperCase());
    await expect(page.getByText('Already in your word list.', { exact: true })).toBeVisible();
    await expect(page.getByText('+ Add to my words', { exact: true })).not.toBeVisible();
  });

  test('flags a saved word that has no dictionary entry instead of offering manual entry', async ({ page }) => {
    // "ephemeral" is one of the starter words in a fresh list.
    await page.route('https://freedictionaryapi.com/**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ word: 'ephemeral', entries: [] }),
      }),
    );
    await lookUp(page, 'ephemeral');

    await expect(page.getByText('Already in your word list.', { exact: true })).toBeVisible();
    await expect(page.getByPlaceholder('Your definition')).not.toBeVisible();
  });
});

test.describe('Sorting the word list', () => {
  test('defaults to alphabetical order', async ({ page }) => {
    await addLookedUpWord(page, MOCK_WORD); // "serendipity" — sorts between the two seed words
    await page.goto('/words');

    const ephemeralBox = await page.getByText('ephemeral', { exact: true }).boundingBox();
    const serendipityBox = await page.getByText(MOCK_WORD, { exact: true }).boundingBox();
    const ubiquitousBox = await page.getByText('ubiquitous', { exact: true }).boundingBox();
    expect(ephemeralBox!.y).toBeLessThan(serendipityBox!.y);
    expect(serendipityBox!.y).toBeLessThan(ubiquitousBox!.y);
  });

  test('sorts newest-first', async ({ page }) => {
    await addLookedUpWord(page, MOCK_WORD);
    await page.goto('/words');
    await page.getByText('Newest', { exact: true }).click();

    const newestBox = await page.getByText(MOCK_WORD, { exact: true }).boundingBox();
    const seedBox = await page.getByText('ephemeral', { exact: true }).boundingBox();
    expect(newestBox!.y).toBeLessThan(seedBox!.y);
  });

  test('sorts words needing practice first', async ({ page }) => {
    await page.goto('/quiz');
    await page.getByText('Start quiz', { exact: true }).click();

    // Deliberately mismatch "ephemeral" first so its recorded result is incorrect.
    await page.getByTestId('quiz-words-column').getByText('ephemeral', { exact: true }).click();
    await page
      .getByTestId('quiz-definitions-column')
      .getByText('Present, appearing, or found everywhere.', { exact: true })
      .click();

    // Now match both correctly.
    await page.getByTestId('quiz-words-column').getByText('ephemeral', { exact: true }).click();
    await page
      .getByTestId('quiz-definitions-column')
      .getByText('Lasting for a very short time.', { exact: true })
      .click();
    await page.getByTestId('quiz-words-column').getByText('ubiquitous', { exact: true }).click();
    await page
      .getByTestId('quiz-definitions-column')
      .getByText('Present, appearing, or found everywhere.', { exact: true })
      .click();

    await page.getByText('Done', { exact: true }).click();
    await page.getByText('Needs practice', { exact: true }).click();

    const ephemeralBox = await page.getByText('ephemeral', { exact: true }).boundingBox();
    const ubiquitousBox = await page.getByText('ubiquitous', { exact: true }).boundingBox();
    expect(ephemeralBox!.y).toBeLessThan(ubiquitousBox!.y);
  });
});

test.describe('Deleting words', () => {
  test('deletes a word from the list immediately, with an undo option', async ({ page }) => {
    await page.goto('/words');
    await expect(page.getByText('ephemeral', { exact: true })).toBeVisible();

    await page.getByText('ephemeral', { exact: true }).click();
    await expect(page.getByText('Delete word', { exact: true })).toBeVisible();
    await page.getByText('Delete word', { exact: true }).click();

    await expect(page.getByPlaceholder('Search your words')).toBeVisible();
    await expect(page.getByText('ephemeral', { exact: true })).not.toBeVisible();
    await expect(page.getByTestId('undo-toast')).toBeVisible();
    await expect(page.getByText('“ephemeral” deleted', { exact: true })).toBeVisible();
  });

  test('undo restores a deleted word with its original data', async ({ page }) => {
    await page.goto('/words');
    await page.getByText('ephemeral', { exact: true }).click();
    await page.getByText('Delete word', { exact: true }).click();
    await expect(page.getByText('ephemeral', { exact: true })).not.toBeVisible();

    await page.getByText('Undo', { exact: true }).click();

    await expect(page.getByText('ephemeral', { exact: true })).toBeVisible();
    await expect(page.getByTestId('undo-toast')).not.toBeVisible();

    // Restored word should still open normally with its original definition.
    await page.getByText('ephemeral', { exact: true }).click();
    await expect(
      page.getByTestId('word-detail-screen').getByText('Lasting for a very short time.', { exact: true }),
    ).toBeVisible();
  });
});

test.describe('Notes on a word', () => {
  test('adds a note that persists across reload', async ({ page }) => {
    await page.goto('/words');
    await page.getByText('ephemeral', { exact: true }).click();
    const detail = page.getByTestId('word-detail-screen');
    await expect(detail.getByText('Add a note', { exact: true })).toBeVisible();

    await detail.getByText('Add a note', { exact: true }).click();
    await page.getByPlaceholder('Add a note').fill('Remember: like a mayfly.');
    await page.getByText('Save', { exact: true }).click();

    await expect(detail.getByText('Remember: like a mayfly.', { exact: true })).toBeVisible();

    await page.reload();
    await expect(detail.getByText('Remember: like a mayfly.', { exact: true })).toBeVisible();
  });

  test('can edit and clear an existing note', async ({ page }) => {
    await page.goto('/words');
    await page.getByText('ephemeral', { exact: true }).click();
    const detail = page.getByTestId('word-detail-screen');

    await detail.getByText('Add a note', { exact: true }).click();
    await page.getByPlaceholder('Add a note').fill('First note');
    await page.getByText('Save', { exact: true }).click();
    await expect(detail.getByText('First note', { exact: true })).toBeVisible();

    await detail.getByText('First note', { exact: true }).click();
    await page.getByPlaceholder('Add a note').fill('');
    await page.getByText('Save', { exact: true }).click();

    await expect(detail.getByText('Add a note', { exact: true })).toBeVisible();
  });
});

test.describe('Word detail with an untrusted id', () => {
  for (const id of ['__proto__', 'constructor', 'toString', 'hasOwnProperty']) {
    test(`shows "not found" instead of crashing for /word/${id}`, async ({ page }) => {
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await page.goto(`/word/${id}`);

      await expect(page.getByText('This word no longer exists.', { exact: true })).toBeVisible();
      expect(pageErrors).toEqual([]);
    });
  }
});
