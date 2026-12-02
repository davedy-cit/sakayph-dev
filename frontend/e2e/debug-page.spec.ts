import { test, expect, Page } from '@playwright/test';

test.describe('Debug Page Content', () => {
  test('should show what is on login page', async ({ page }) => {
    await page.goto('/login');
    await page.waitForLoadState('networkidle');

    // Print page content
    const content = await page.content();
    console.log('=== LOGIN PAGE CONTENT ===');
    console.log(content.substring(0, 5000));
  });

  test('should show what is on driver dashboard (redirect)', async ({ page }) => {
    await page.goto('/driver/dashboard');
    // Wait a bit for redirect
    await page.waitForTimeout(3000);

    const content = await page.content();
    console.log('=== DRIVER DASHBOARD REDIRECT CONTENT ===');
    console.log(content.substring(0, 5000));

    // Check URL
    console.log('Current URL:', page.url());
  });

  test('should show what is on register page', async ({ page }) => {
    await page.goto('/register');
    await page.waitForLoadState('networkidle');

    const content = await page.content();
    console.log('=== REGISTER PAGE CONTENT ===');
    console.log(content.substring(0, 5000));
  });
});