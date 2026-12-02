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

test.describe('Driver Login & Redirection Flow', () => {

  test.setTimeout(120000);

  test.describe('Protected Routes - Redirect to Login', () => {
    test('should redirect to login when accessing driver dashboard without authentication', async ({ page }) => {
      await page.goto('/driver/dashboard');
      // Wait for redirect to complete - the protected route will redirect to login
      await page.waitForURL(/.*login/);
      // Wait for page to be ready - don't wait for networkidle due to Vite HMR
      await page.waitForSelector('h3:has-text("Welcome to Sakay.ph")', { timeout: 15000 });

      // Should redirect to login page
      await expect(page.locator('h3:has-text("Welcome to Sakay.ph")')).toBeVisible();
      // Use label for "Phone Number" to avoid strict mode violation
      await expect(page.locator('label:has-text("Phone Number")')).toBeVisible();
    });

    test('should redirect to login when accessing LGU dashboard without authentication', async ({ page }) => {
      await page.goto('/lgu/dashboard');
      // Wait for redirect to complete
      await page.waitForURL(/.*login/);
      await page.waitForSelector('h3:has-text("Welcome to Sakay.ph")', { timeout: 15000 });

      // Should redirect to login page
      await expect(page.locator('h3:has-text("Welcome to Sakay.ph")')).toBeVisible();
    });

    test('should redirect to login when accessing accreditation status without authentication', async ({ page }) => {
      await page.goto('/driver/accreditation/status');
      // Wait for redirect to complete
      await page.waitForURL(/.*login/);
      await page.waitForSelector('h3:has-text("Welcome to Sakay.ph")', { timeout: 15000 });

      // Should redirect to login page
      await expect(page.locator('h3:has-text("Welcome to Sakay.ph")')).toBeVisible();
    });
  });

  test.describe('Driver Registration & Login Flow', () => {
    test.setTimeout(180000);
    test('should register a new driver, verify OTP, then login and redirect to driver dashboard', async ({ page }) => {
      const driver = generateTestDriver();

      // Step 1: Go to registration page
      await page.goto('/register');
      await page.waitForSelector('h1:has-text("Create Account")', { timeout: 15000 });

      // Verify we're on the register page
      await expect(page.locator('h1:has-text("Create Account")')).toBeVisible();

      // Step 2: Select Driver account type - use the first "Driver" button
      await page.locator('button:has-text("Driver")').first().click();
      await page.waitForTimeout(500);

      // Step 3: Fill registration form
      await page.fill('input[name="full_name"]', driver.fullName);
      await fillPhoneInput(page, driver.phone);
      await page.fill('input[name="email"]', driver.email);
      await page.fill('input[name="password"]', driver.password);
      await page.fill('input[name="confirm_password"]', driver.password);

      // Step 4: Send OTP
      await page.click('button[type="submit"]:has-text("Send OTP & Continue")');
      // Wait for OTP step to show
      await page.waitForSelector('text=Verification Code', { timeout: 30000 });

      // Step 5: Verify OTP (test OTP is 123456 in test fixtures)
      await fillOTPInputs(page, testOTP);
      await page.click('button[type="submit"]:has-text("Verify & Register")');
      // Wait for redirect to login
      await page.waitForURL(/.*login/);
      await page.waitForSelector('h3:has-text("Welcome to Sakay.ph")', { timeout: 30000 });

      // Step 6: Should redirect to login page
      await expect(page.locator('h3:has-text("Welcome to Sakay.ph")')).toBeVisible();

      // Step 7: Login with phone
      await fillPhoneInput(page, driver.phone);
      await page.click('button[type="submit"]:has-text("Send OTP")');
      // Wait for OTP step
      await page.waitForSelector('text=Verification Code', { timeout: 30000 });

      // Step 8: Verify login OTP
      await fillOTPInputs(page, testOTP);
      await page.click('button[type="submit"]:has-text("Verify & Login")');
      // Wait for redirect to driver dashboard
      await page.waitForURL(/.*driver\/dashboard/);
      await page.waitForSelector('h1:has-text("Driver Dashboard")', { timeout: 30000 });

      // Step 9: Should redirect to driver dashboard
      await expect(page.locator('h1:has-text("Driver Dashboard")')).toBeVisible();
    });
  });

  test.describe('LGU Officer Login Flow', () => {
    test('should show login page for LGU officer', async ({ page }) => {
      // Go to login page
      await page.goto('/login');
      await page.waitForSelector('h3:has-text("Welcome to Sakay.ph")', { timeout: 15000 });

      // Verify we're on the login page
      await expect(page.locator('h3:has-text("Welcome to Sakay.ph")')).toBeVisible();

      // Try to login with non-existent LGU officer
      await fillPhoneInput(page, '09170000001');
      await page.click('button[type="submit"]:has-text("Send OTP")');
      // Wait for OTP step or error
      await page.waitForTimeout(3000);

      // Just verify we're on the OTP step or got an error
      const hasOTP = await page.locator('text=Verification Code').isVisible().catch(() => false);
      const hasError = await page.locator('text=Invalid credentials, text=not found').isVisible().catch(() => false);

      expect(hasOTP || hasError).toBeTruthy();
    });
  });
});