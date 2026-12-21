import { test, expect } from '@playwright/test';

test.describe('Default tab', () => {
  test('the app opens on the Dictionary tab', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByPlaceholder('Look up a word')).toBeVisible();
    await expect(page.getByPlaceholder('Search your words')).toHaveCount(0);
  });

  test('My Words is still reachable from its tab', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('tab', { name: /My Words/ }).click();
    await expect(page).toHaveURL(/\/words$/);
    await expect(page.getByPlaceholder('Search your words')).toBeVisible();
  });
});
