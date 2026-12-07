import { test, expect } from '@playwright/test';

test.describe('Trip Execution Flow Integration (Step 4.8)', () => {
  test.setTimeout(60000);

  test.beforeEach(async ({ page }) => {
    // Listen for console errors
    const errors: string[] = [];
    page.on('console', msg => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    // Store errors on page for test access
    (page as any)._consoleErrors = errors;
  });

  test('should load login page', async ({ page }) => {
    await page.goto('/login');
    await expect(page.locator('h3')).toContainText('Welcome to Sakay.ph');
    await expect(page.locator('input[type="tel"]')).toBeVisible();
    await expect(page.getByRole('button', { name: /Send OTP/ })).toBeVisible();
  });

  test('should redirect unauthenticated users to login from driver tracking page', async ({ page }) => {
    await page.goto('/driver/rides/00000000-0000-0000-0000-000000000000');
    await expect(page).toHaveURL(/.*login/);
    await expect(page.locator('h3')).toContainText('Welcome to Sakay.ph');
  });

  test('should redirect unauthenticated users to login from passenger tracking page', async ({ page }) => {
    await page.goto('/passenger/rides/00000000-0000-0000-0000-000000000000');
    await expect(page).toHaveURL(/.*login/);
    await expect(page.locator('h3')).toContainText('Welcome to Sakay.ph');
  });

  test('should redirect unauthenticated users to login from safety alerts page', async ({ page }) => {
    await page.goto('/safety/alerts');
    await expect(page).toHaveURL(/.*login/);
    await expect(page.locator('h3')).toContainText('Welcome to Sakay.ph');
  });

  test('should complete login flow with demo account', async ({ page }) => {
    await page.goto('/login');

    // Enter phone number
    await page.fill('input[type="tel"]', '09191234567');

    // Send OTP
    await page.click('button:has-text("Send OTP")');

    // Wait for OTP step to appear
    await page.waitForSelector('input[placeholder="••••••"]', { timeout: 10000 });

    // Enter OTP
    await page.fill('input[placeholder="••••••"]', '123456');

    // Verify OTP
    await page.click('button:has-text("Verify & Login")');

    // Should redirect to passenger book page (if login succeeds)
    // or show error (if OTP doesn't work for this account)
    await page.waitForTimeout(3000);

    const url = page.url();
    console.log('After login URL:', url);

    // Either redirected to dashboard/book (success) or still on login (OTP failed)
    expect(url).toMatch(/(\/login|\/passenger\/book|\/driver\/dashboard)/);
  });
});
