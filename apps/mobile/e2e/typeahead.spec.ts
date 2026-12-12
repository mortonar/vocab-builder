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
