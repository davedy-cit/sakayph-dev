import { test, expect, Page } from '@playwright/test';
import { fillPhoneInput } from './fixtures';

// Generate unique test data for each test run
function generateTestDriver() {
  const suffix = Date.now().toString().slice(-7);
  return {
    phone: `0917${suffix}`,
    fullName: `Test Driver ${suffix}`,
    password: 'TestPass123!',
    email: `driver${suffix}@test.com`,
  };
}

test.describe('Driver Registration - Step 1', () => {

  test.setTimeout(60000);

  test('should fill registration form and send OTP', async ({ page }) => {
    const driver = generateTestDriver();
    console.log('Test driver:', driver);

    // Step 1: Go to registration page
    console.log('Going to /register');
    await page.goto('/register');
    await page.waitForSelector('h1:has-text("Create Account")', { timeout: 15000 });
    console.log('On register page');

    // Step 2: Select Driver account type
    await page.locator('button:has-text("Driver")').first().click();
    await page.waitForTimeout(500);
    console.log('Selected Driver');

    // Step 3: Fill registration form
    await page.fill('input[name="full_name"]', driver.fullName);
    await fillPhoneInput(page, driver.phone);
    await page.fill('input[name="email"]', driver.email);
    await page.fill('input[name="password"]', driver.password);
    await page.fill('input[name="confirm_password"]', driver.password);
    console.log('Filled form');

    // Step 4: Send OTP
    console.log('Clicking Send OTP');
    await page.click('button[type="submit"]:has-text("Send OTP & Continue")');
    console.log('Clicked Send OTP');

    // Wait for OTP step to show
    await page.waitForSelector('text=Verification Code', { timeout: 30000 });
    console.log('OTP step shown');

    // Verify we're on OTP step
    await expect(page.locator('text=Verification Code')).toBeVisible();
    console.log('Test passed!');
  });
});