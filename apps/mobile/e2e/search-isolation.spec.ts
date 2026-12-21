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

/** Taps a bottom tab by its label, the way a user would (not via URL). */
async function openTab(page: Page, label: string) {
  await page.getByText(label, { exact: true }).filter({ visible: true }).last().click();
}

test.describe('Search fields are independent', () => {
  test('a dictionary lookup does not fill in the My Words search', async ({ page }) => {
    await mockDictionaryApi(page);
    await page.goto('/words');
    await expect(page.getByPlaceholder('Search your words')).toBeVisible();

    await openTab(page, 'Dictionary');
    const lookupInput = page.getByPlaceholder('Look up a word');
    await lookupInput.fill(WORD);
    await lookupInput.press('Enter');
    await expect(page.getByText('+ Add to my words', { exact: true })).toBeVisible();

    await openTab(page, 'My Words');
    await expect(page.getByPlaceholder('Search your words')).toHaveValue('');
  });

  test('typing in the My Words search does not fill in the dictionary lookup', async ({ page }) => {
    await page.goto('/words');
    await page.getByPlaceholder('Search your words').fill('eph');

    await openTab(page, 'Dictionary');
    await expect(page.getByPlaceholder('Look up a word')).toHaveValue('');
  });
});
