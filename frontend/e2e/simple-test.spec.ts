import { test, expect } from '@playwright/test';

test.describe('Simple Test', () => {
  test.setTimeout(60000);

  test('should load login page', async ({ page }) => {
    console.log('Going to /login');
    await page.goto('/login');
    console.log('Waiting for h3');
    await page.waitForSelector('h3', { timeout: 30000 });
    console.log('Found h3');
    const text = await page.locator('h3').textContent();
    console.log('h3 text:', text);
    await expect(page.locator('h3')).toContainText('Welcome to Sakay.ph');
  });

  test('should redirect from driver dashboard to login', async ({ page }) => {
    console.log('Going to /driver/dashboard');
    await page.goto('/driver/dashboard');
    console.log('Waiting for URL to contain login');
    await page.waitForURL(/.*login/, { timeout: 30000 });
    console.log('URL:', page.url());
    await page.waitForSelector('h3', { timeout: 30000 });
    const text = await page.locator('h3').textContent();
    console.log('h3 text:', text);
    await expect(page.locator('h3')).toContainText('Welcome to Sakay.ph');
  });
});