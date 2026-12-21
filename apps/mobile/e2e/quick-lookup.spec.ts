import { test, expect, type Page } from '@playwright/test';

// The lookup route is what Android's text-selection menu opens (vocabbuilder://lookup?word=…);
// on web the same route is reachable as /lookup?word=…, which lets us test the screen here.

const DEFINITION = 'Lasting for a very short time.';

async function mockDictionaryApi(page: Page, entries: unknown[]) {
  await page.route('https://freedictionaryapi.com/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ word: 'fleeting', entries }),
    }),
  );
}

test.describe('Quick lookup (text-selection link)', () => {
  test('cleans up the selection, shows the definition and adds the word', async ({ page }) => {
    await mockDictionaryApi(page, [{ partOfSpeech: 'adjective', senses: [{ definition: DEFINITION }] }]);
    await page.goto('/lookup?word=%22fleeting%2C%22&from=selection');

    const screen = page.getByTestId('quick-lookup-screen');
    await expect(screen.getByText(DEFINITION)).toBeVisible();
    await screen.getByText('+ Add to my words', { exact: true }).click();
    await expect(screen.getByText('Added to your word list.')).toBeVisible();

    await screen.getByText('Open word', { exact: true }).click();
    await expect(page.getByTestId('word-detail-screen')).toBeVisible();
  });

  test('offers manual entry when no definition is found', async ({ page }) => {
    await mockDictionaryApi(page, []);
    await page.goto('/lookup?word=zzzznonword');

    const screen = page.getByTestId('quick-lookup-screen');
    await expect(screen.getByText('No definition found.')).toBeVisible();
    await screen.getByPlaceholder('Enter a definition').fill('A made-up word.');
    await screen.getByText('+ Add to my words', { exact: true }).click();
    await expect(screen.getByText('Added to your word list.')).toBeVisible();
  });

  test('rejects a selection that is not a word', async ({ page }) => {
    await page.goto('/lookup?word=%20...%20');
    await expect(page.getByText("That selection doesn't look like a word", { exact: false })).toBeVisible();
  });
});
