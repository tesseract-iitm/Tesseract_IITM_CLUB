import { test, expect } from '@playwright/test';

test.describe('Web smoke', () => {
  test('code of conduct is reachable, also from the old privacy policy link', async ({ page }) => {
    await page.goto('/privacy-policy');

    await expect(page).toHaveURL(/\/code-of-conduct$/);
    await expect(page).toHaveTitle(/Code of Conduct/i);
    await expect(page.getByRole('heading', { name: /^Code of Conduct$/i })).toBeVisible();
  });

  test('email sign-in form is accessible', async ({ page }) => {
    await page.goto('/signin');

    await page.getByRole('button', { name: /Sign in with Email/i }).click();

    await expect(page.getByLabel(/^Email$/i)).toBeVisible();
    await expect(page.getByLabel(/^Password$/i)).toBeVisible();
    await expect(page.locator('form button[type="submit"]')).toBeVisible();
  });
});
