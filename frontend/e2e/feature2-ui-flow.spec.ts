import { test, expect, Page } from '@playwright/test';
import {
  testDriver,
  testLGUOfficer,
  testOTP,
  waitForToast,
  fillPhoneInput,
  fillOTPInputs,
  waitForNavigation,
} from './fixtures';

test.describe('Feature #2: Driver Onboarding - UI Flow Tests', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
  });

  test.describe('Driver Registration Flow', () => {
    test('should navigate to driver registration page', async ({ page }) => {
      await page.click('text=Register as Driver, text=Driver Registration, a[href*="driver/register"]');
      await waitForNavigation(page, /.*driver.*register/);
      await expect(page.locator('h1, h2')).toContainText(/Driver Registration|Register as Driver/i);
    });

    test('should fill registration form and submit', async ({ page }) => {
      await page.goto('/driver/register');
      await page.waitForLoadState('networkidle');

      // Fill registration form
      await page.fill('input[name="full_name"]', testDriver.fullName);
      await fillPhoneInput(page, testDriver.phone);
      await page.fill('input[name="email"]', testDriver.email);
      await page.fill('input[name="password"]', testDriver.password);
      await page.fill('input[name="confirm_password"]', testDriver.password);

      // Submit
      await page.click('button[type="submit"]:has-text("Register"), button:has-text("Sign Up")');

      // Should show OTP verification page
      await waitForNavigation(page, /.*verify.*otp|.*otp.*verify/);
      await expect(page.locator('text=OTP, text=Verification, text=verification')).toBeVisible();
    });

    test('should verify OTP and redirect to profile completion', async ({ page }) => {
      await page.goto('/verify-otp');
      await page.waitForLoadState('networkidle');

      // Fill OTP inputs
      await fillOTPInputs(page, testOTP);

      // Submit OTP
      await page.click('button[type="submit"]:has-text("Verify"), button:has-text("Continue")');

      // Should redirect to profile completion or dashboard
      await waitForNavigation(page);
      await expect(page.locator('text=Profile, text=Complete Profile, text=Dashboard')).toBeVisible({ timeout: 10000 });
    });
  });

  test.describe('Driver Profile Completion', () => {
    test('should complete driver profile with license info', async ({ page }) => {
      await page.goto('/driver/profile');
      await page.waitForLoadState('networkidle');

      // Fill license number
      await page.fill('input[name="license_number"]', testDriver.licenseNumber);

      // Select vehicle type
      await page.selectOption('select[name="vehicle_type"]', 'car');

      // Fill vehicle details
      await page.fill('input[name="plate_number"]', 'ABC1234');
      await page.fill('input[name="brand"]', 'Toyota');
      await page.fill('input[name="model"]', 'Vios');
      await page.fill('input[name="year"]', '2022');
      await page.fill('input[name="color"]', 'White');

      // Submit
      await page.click('button[type="submit"]:has-text("Save"), button:has-text("Continue")');

      await waitForToast(page, 'Profile saved');
    });
  });

  test.describe('Accreditation Application (Sertipikadong Manong)', () => {
    test('should apply for accreditation with LGU selection', async ({ page }) => {
      await page.goto('/driver/accreditation/apply');
      await page.waitForLoadState('networkidle');

      // Select LGU unit
      await page.selectOption('select[name="lgu_unit"]', { index: 1 }); // Select first available

      // Fill franchise info
      await page.fill('input[name="franchise_number"]', 'FRN-2024-E2E-001');
      await page.fill('input[name="franchise_expiry"]', '2026-12-31');

      // Vehicle details (may be pre-filled from profile)
      await page.fill('input[name="plate_number"]', 'E2E1234');
      await page.fill('input[name="brand"]', 'Toyota');
      await page.fill('input[name="model"]', 'Vios');
      await page.fill('input[name="year"]', '2022');
      await page.fill('input[name="color"]', 'White');

      // Submit application
      await page.click('button[type="submit"]:has-text("Apply"), button:has-text("Submit Application")');

      await waitForToast(page, 'Application submitted');

      // Should show accreditation status page
      await waitForNavigation(page, /.*accreditation.*status/);
      await expect(page.locator('text=Pending, text=pending')).toBeVisible();
    });

    test('should show accreditation status with badge number after approval', async ({ page }) => {
      await page.goto('/driver/accreditation/status');
      await page.waitForLoadState('networkidle');

      // Check status displays
      await expect(page.locator('text=Status, text=status')).toBeVisible();
      await expect(page.locator('text=Badge, text=badge')).toBeVisible();
    });
  });

  test.describe('Document Upload', () => {
    test('should upload required documents', async ({ page }) => {
      await page.goto('/driver/documents');
      await page.waitForLoadState('networkidle');

      // Upload license
      await page.setInputFiles('input[name="license_file"], input[data-testid="license-upload"]', {
        name: 'license.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from('dummy license content'),
      });

      // Upload OR/CR
      await page.setInputFiles('input[name="orcr_file"], input[data-testid="orcr-upload"]', {
        name: 'orcr.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from('dummy orcr content'),
      });

      // Upload insurance
      await page.setInputFiles('input[name="insurance_file"], input[data-testid="insurance-upload"]', {
        name: 'insurance.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from('dummy insurance content'),
      });

      // Submit
      await page.click('button:has-text("Upload"), button:has-text("Submit Documents")');

      await waitForToast(page, 'Documents uploaded');
    });
  });

  test.describe('LGU Officer Dashboard', () => {
    test('should login as LGU officer', async ({ page }) => {
      await page.goto('/lgu/login');
      await page.waitForLoadState('networkidle');

      await fillPhoneInput(page, testLGUOfficer.phone);
      await page.fill('input[name="password"]', testLGUOfficer.password);
      await page.click('button[type="submit"]:has-text("Login"), button:has-text("Sign In")');

      await waitForNavigation(page, /.*lgu.*dashboard|.*officer.*dashboard/);
      await expect(page.locator('text=LGU Dashboard, text=Officer Dashboard, text=Pending Applications')).toBeVisible();
    });

    test('should view pending accreditations', async ({ page }) => {
      await page.goto('/lgu/dashboard');
      await page.waitForLoadState('networkidle');

      await expect(page.locator('text=Pending, text=pending')).toBeVisible();
      // Should list applications
      await expect(page.locator('table, .application-list, [data-testid="application-list"]')).toBeVisible();
    });

    test('should review and approve accreditation', async ({ page }) => {
      await page.goto('/lgu/dashboard');
      await page.waitForLoadState('networkidle');

      // Click on first pending application
      await page.click('button:has-text("Review"), a:has-text("Review"), [data-testid="review-btn"]');

      await waitForNavigation(page, /.*review/);

      // View documents
      await expect(page.locator('text=License, text=OR/CR, text=Insurance')).toBeVisible();

      // Approve
      await page.fill('textarea[name="notes"], input[name="notes"]', 'All documents verified. Approved.');
      await page.click('button:has-text("Approve"), button:has-text("Accept")');

      await waitForToast(page, 'approved');
    });
  });

  test.describe('Badge Verification - Public', () => {
    test('should verify badge on public verification page', async ({ page }) => {
      await page.goto('/verify-badge');
      await page.waitForLoadState('networkidle');

      // Enter badge number (using test badge from API test)
      await page.fill('input[name="badge_number"], input[placeholder*="badge" i]', 'SAKAY-2024-000001');
      await page.click('button:has-text("Verify"), button:has-text("Check")');

      // Should show verification result
      await expect(page.locator('text=Verified, text=verified, text=Valid, text=valid')).toBeVisible({ timeout: 10000 });
      await expect(page.locator('text=Driver, text=driver')).toBeVisible();
      await expect(page.locator('text=LGU, text=lgu')).toBeVisible();
    });

    test('should show invalid for fake badge', async ({ page }) => {
      await page.goto('/verify-badge');
      await page.waitForLoadState('networkidle');

      await page.fill('input[name="badge_number"], input[placeholder*="badge" i]', 'FAKE-BADGE-123');
      await page.click('button:has-text("Verify"), button:has-text("Check")');

      await expect(page.locator('text=Invalid, text=invalid, text=Not Found, text=not found')).toBeVisible({ timeout: 10000 });
    });
  });

  test.describe('Maps Integration', () => {
    test('should load map on driver dashboard', async ({ page }) => {
      await page.goto('/driver/dashboard');
      await page.waitForLoadState('networkidle');

      // Check for map container
      await expect(page.locator('.leaflet-container, [data-testid="map"], .map-container')).toBeVisible({ timeout: 15000 });
    });

    test('should autocomplete addresses in search', async ({ page }) => {
      await page.goto('/driver/dashboard');
      await page.waitForLoadState('networkidle');

      // Find address search input
      const searchInput = page.locator('input[placeholder*="address" i], input[placeholder*="search" i], input[name="pickup"]').first();
      if (await searchInput.isVisible()) {
        await searchInput.fill('Quezon City Hall');
        await page.waitForTimeout(1000); // Wait for autocomplete

        // Check for suggestions dropdown
        await expect(page.locator('[role="listbox"], .autocomplete-dropdown, .suggestions')).toBeVisible({ timeout: 5000 });
      }
    });

    test('should calculate route between pickup and dropoff', async ({ page }) => {
      await page.goto('/driver/dashboard');
      await page.waitForLoadState('networkidle');

      const pickupInput = page.locator('input[name="pickup"], input[placeholder*="pickup" i]').first();
      const dropoffInput = page.locator('input[name="dropoff"], input[placeholder*="drop" i]').first();

      if (await pickupInput.isVisible() && await dropoffInput.isVisible()) {
        await pickupInput.fill('Quezon City Hall');
        await page.waitForTimeout(500);
        await page.keyboard.press('Enter');

        await dropoffInput.fill('Manila City Hall');
        await page.waitForTimeout(500);
        await page.keyboard.press('Enter');

        // Wait for route to be calculated
        await page.waitForTimeout(3000);

        // Check for route display
        await expect(page.locator('text=Distance, text=duration, text=km, text=min')).toBeVisible({ timeout: 10000 });
      }
    });
  });
});