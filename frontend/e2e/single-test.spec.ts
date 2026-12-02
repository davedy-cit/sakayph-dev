import { test, expect } from '@playwright/test';

test.describe('Single Test', () => {
  test.setTimeout(30000);

  test('should load login page and find welcome text', async ({ page }) => {
    console.log('Going to /login');
    await page.goto('/login');
    console.log('Waiting for welcome text');
    await page.waitForSelector('h3:has-text("Welcome to Sakay.ph")', { timeout: 15000 });
    console.log('Found welcome text');
    await expect(page.locator('h3:has-text("Welcome to Sakay.ph")')).toBeVisible();
    console.log('Test passed');
  });
});