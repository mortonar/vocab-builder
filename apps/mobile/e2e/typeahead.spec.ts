import { test, expect, type Page } from '@playwright/test';

const WORD = 'serendipity';

async function mockDictionaryApi(page: Page) {
  await page.route('https://freedictionaryapi.com/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        word: WORD,
        entries: [
          {
            partOfSpeech: 'noun',
            senses: [{ definition: 'The occurrence of events by chance in a happy or beneficial way.' }],
          },
        ],
      }),
    }),
  );
}

test.describe('Dictionary suggestion list', () => {
  test.beforeEach(async ({ page }) => {
    await mockDictionaryApi(page);
    await page.goto('/dictionary');
    await page.getByPlaceholder('Look up a word').fill('serendip');
    await expect(page.getByTestId('typeahead-suggestions')).toBeVisible();
  });

  test('closes after picking a suggestion', async ({ page }) => {
    await page.getByTestId('typeahead-suggestions').getByText(WORD, { exact: true }).click();

    await expect(page.getByText('+ Add to my words', { exact: true })).toBeVisible();
    await expect(page.getByTestId('typeahead-suggestions')).toBeHidden();
  });

  test('closes after tapping Look up', async ({ page }) => {
    await page.getByText('Look up', { exact: true }).click();

    await expect(page.getByText('+ Add to my words', { exact: true })).toBeVisible();
    await expect(page.getByTestId('typeahead-suggestions')).toBeHidden();
  });

  test('closes after pressing Enter, and reopens when typing again', async ({ page }) => {
    const input = page.getByPlaceholder('Look up a word');
    await input.press('Enter');
    await expect(page.getByTestId('typeahead-suggestions')).toBeHidden();

    await input.click();
    await input.pressSequentially('x');
    await input.press('Backspace');
    await expect(page.getByTestId('typeahead-suggestions')).toBeVisible();
  });
});

test.describe('Words missing from the bundled word list', () => {
  // "empath" and "empathx" aren't in the bundled word list; "empathetic" is.
  test.beforeEach(async ({ page }) => {
    await page.route('https://freedictionaryapi.com/**', (route) => {
      const word = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop() ?? '');
      const entries =
        word === 'empath' ? [{ partOfSpeech: 'noun', senses: [{ definition: 'One who feels empathy.' }] }] : [];
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ word, entries }) });
    });
    await page.goto('/dictionary');
  });

  test('offers a typed word that the dictionary knows', async ({ page }) => {
    await page.getByPlaceholder('Look up a word').fill('empath');
    const list = page.getByTestId('typeahead-suggestions');
    await expect(list.getByText('empath', { exact: true })).toBeVisible();
    await expect(list.getByText('empathetic', { exact: true })).toBeVisible();
  });

  test('does not offer a typed non-word', async ({ page }) => {
    const lookup = page.waitForRequest((request) => request.url().endsWith('/empathx'));
    await page.getByPlaceholder('Look up a word').fill('empathx');
    await lookup;
    // Give the (empty) answer time to come back and render if it were going to.
    await page.waitForTimeout(500);
    await expect(page.getByTestId('typeahead-suggestions')).toBeHidden();
  });
});
