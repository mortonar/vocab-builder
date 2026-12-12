import { test, expect, type Locator, type Page } from '@playwright/test';

async function box(locator: Locator) {
  const b = await locator.boundingBox();
  if (!b) throw new Error('element has no bounding box');
  return b;
}

async function viewportHeight(page: Page) {
  const size = page.viewportSize();
  if (!size) throw new Error('no viewport');
  return size.height;
}

test.describe('Search bars sit at the bottom of the screen', () => {
  test('My Words search is in the bottom part of the screen', async ({ page }) => {
    await page.goto('/');
    const search = await box(page.getByPlaceholder('Search your words'));
    expect(search.y).toBeGreaterThan((await viewportHeight(page)) * 0.6);
  });

  test('Dictionary search is in the bottom part of the screen, with suggestions opening above it', async ({
    page,
  }) => {
    await page.goto('/dictionary');
    const input = page.getByPlaceholder('Look up a word');
    const inputBox = await box(input);
    expect(inputBox.y).toBeGreaterThan((await viewportHeight(page)) * 0.6);

    await input.fill('serendip');
    const list = page.getByTestId('typeahead-suggestions');
    await expect(list).toBeVisible();
    const listBox = await box(list);
    expect(listBox.y + listBox.height).toBeLessThanOrEqual(inputBox.y + 1);
  });
});
