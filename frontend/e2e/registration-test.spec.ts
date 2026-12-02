import { test, expect, Page } from '@playwright/test';
import { testOTP, fillPhoneInput, fillOTPInputs } from './fixtures';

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

test.describe('Driver Registration Flow', () => {

  test.setTimeout(180000);

  test('should register a new driver and verify OTP', async ({ page }) => {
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
    // Wait for OTP step to show
    await page.waitForSelector('text=Verification Code', { timeout: 30000 });
    console.log('OTP step shown');

    // Step 5: Verify OTP
    await fillOTPInputs(page, testOTP);
    console.log('Filled OTP');
    await page.click('button[type="submit"]:has-text("Verify & Register")');
    console.log('Clicked Verify & Register');

    // Wait for redirect to login
    await page.waitForURL(/.*login/, { timeout: 30000 });
    console.log('Redirected to login');
    await page.waitForSelector('h3:has-text("Welcome to Sakay.ph")', { timeout: 30000 });
    console.log('Login page loaded');

    // Verify on login page
    await expect(page.locator('h3:has-text("Welcome to Sakay.ph")')).toBeVisible();
    console.log('Test passed!');
  });
});