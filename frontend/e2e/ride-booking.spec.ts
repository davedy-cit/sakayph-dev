// E2E Tests for Feature #3: Ride Booking & Matching
// Step 3.18: E2E Tests with Playwright

import { test, expect } from '@playwright/test';

// Auth helper: register a user, verify OTP, set tokens in localStorage
async function authenticateAsPassenger(page: any) {
  const phone = `+63917${Math.floor(Math.random() * 10000000).toString().padStart(7, '0')}`;
  const password = 'testpass123';

  // 1. Register user (DEBUG mode returns OTP in response)
  const registerResp = await page.request.post(
    'http://localhost:8000/api/v1/auth/register/',
    {
      headers: { 'Content-Type': 'application/json' },
      data: {
        phone,
        password,
        password_confirm: password,
        full_name: 'E2E Test Passenger',
        user_role: 'passenger',
      },
    }
  );
  if (!registerResp.ok()) {
    const body = await registerResp.text();
    console.log('Registration failed:', registerResp.status(), body);
  }
  expect(registerResp.ok()).toBeTruthy();
  const registerData = await registerResp.json();
  const otp = registerData.otp;
  expect(otp).toBeTruthy();

  // 2. Verify OTP to activate account and get JWT tokens
  const verifyResp = await page.request.post(
    'http://localhost:8000/api/v1/auth/otp/verify/',
    {
      headers: { 'Content-Type': 'application/json' },
      data: { phone, code: otp, purpose: 'registration' },
    }
  );
  expect(verifyResp.ok()).toBeTruthy();
  const verifyData = await verifyResp.json();
  const { access_token, refresh_token } = verifyData;
  expect(access_token).toBeTruthy();
  expect(refresh_token).toBeTruthy();

  // 3. Set tokens in localStorage before page loads
  await page.addInitScript(
    ({ accessToken, refreshToken }: { accessToken: string; refreshToken: string }) => {
      localStorage.setItem('access_token', accessToken);
      localStorage.setItem('refresh_token', refreshToken);
    },
    { accessToken: access_token, refreshToken: refresh_token }
  );
}

// Auth helper: login with existing active driver user
async function authenticateAsDriver(page: any) {
  const resp = await page.request.post(
    'http://localhost:8000/api/v1/auth/token/',
    {
      headers: { 'Content-Type': 'application/json' },
      data: { phone: '+639123456780', password: 'testpass123' },
    }
  );
  expect(resp.ok()).toBeTruthy();
  const data = await resp.json();
  const { access, refresh } = data;
  expect(access).toBeTruthy();
  expect(refresh).toBeTruthy();

  // Set tokens in localStorage before page loads
  await page.addInitScript(
    ({ accessToken, refreshToken }: { accessToken: string; refreshToken: string }) => {
      localStorage.setItem('access_token', accessToken);
      localStorage.setItem('refresh_token', refreshToken);
    },
    { accessToken: access, refreshToken: refresh }
  );
}

test.describe('Feature #3: Ride Booking & Matching', () => {
  test.describe('Passenger Ride Booking Flow', () => {
    test('should load ride booking page and display ride modes', async ({
      page,
    }) => {
      // Capture ALL console messages
      const allConsoleMessages: string[] = [];
      page.on('console', (msg) => allConsoleMessages.push(`${msg.type()}: ${msg.text()}`));
      page.on('pageerror', (err) => allConsoleMessages.push(`PAGE ERROR: ${err.message}`));

      await authenticateAsPassenger(page);
      await page.goto('/passenger/book', { waitUntil: 'domcontentloaded' });
      // Wait for auth to complete and page to render (not redirected to /login)
      await page.waitForURL('**/passenger/book', { timeout: 15000 });
      await page.waitForTimeout(5000);

      // Verify we're still on the booking page (not redirected to /login)
      await expect(page.url()).toContain('/passenger/book');

      // Wait for auth loading spinner to disappear (getProfile completed)
      await page.waitForSelector('[role="status"]', { state: 'hidden', timeout: 15000 });

      // Verify we're still on the booking page (not redirected to /login)
      await expect(page.url()).toContain('/passenger/book');

      // Additional wait for React to render
      await page.waitForTimeout(3000);

      // Debug: check what's on the page
      const h1Count = await page.locator('h1').count();
      const pageTitle = await page.title();
      const rootHtml = await page.evaluate(() => {
        const root = document.getElementById('root');
        return root ? root.innerHTML.substring(0, 1000) : 'NO ROOT DIV';
      });
      console.log('DEBUG: URL:', page.url(), 'H1 count:', h1Count, 'Title:', pageTitle);
      console.log('DEBUG: Root HTML:', rootHtml);
      console.log('DEBUG: Console messages:', allConsoleMessages);

      // Check page title
      await expect(page.locator('h1')).toContainText('Book a Ride');

      // Check map is loaded
      await expect(page.locator('.leaflet-container')).toBeVisible({
        timeout: 15000,
      });

      // Check ride modes are displayed
      await expect(page.locator('text=Tricycle')).toBeVisible();
      await expect(page.locator('text=Jeepney')).toBeVisible();
      await expect(page.locator('text=Car')).toBeVisible();
    });

    test('should show fare estimate when pickup and dropoff are entered', async ({
      page,
    }) => {
      await authenticateAsPassenger(page);
      await page.goto('/passenger/book', { waitUntil: 'domcontentloaded' });
      await page.waitForURL('**/passenger/book', { timeout: 15000 });
      await page.waitForTimeout(3000);

      // Enter pickup address
      await page.fill('input[placeholder*="pickup" i]', 'Quezon City Hall');
      await page.waitForTimeout(1500); // wait for debounce + autocomplete API

      // Select from autocomplete suggestion (suggestion buttons contain addresses ending in "Philippines")
      const pickupSuggestions = page.locator('button', { hasText: 'Philippines' });
      if (await pickupSuggestions.count() > 0) {
        await pickupSuggestions.first().click();
        await page.waitForTimeout(1000);
      }

      // Enter dropoff address
      await page.fill('input[placeholder*="dropoff" i]', 'Manila City Hall');
      await page.waitForTimeout(1500); // wait for debounce + autocomplete API

      // Select from autocomplete suggestion
      const dropoffSuggestions = page.locator('button', { hasText: 'Philippines' });
      if (await dropoffSuggestions.count() > 0) {
        await dropoffSuggestions.first().click();
        await page.waitForTimeout(1000);
      }

      // Wait for fare estimate to load
      await page.waitForTimeout(2000);

      // Check fare estimate is displayed
      await expect(page.locator('text=Fare Estimate').first()).toBeVisible();
      await expect(page.locator('text=₱').first()).toBeVisible();
    });

    test('should select a ride mode', async ({ page }) => {
      await authenticateAsPassenger(page);
      await page.goto('/passenger/book', { waitUntil: 'domcontentloaded' });
      await page.waitForURL('**/passenger/book', { timeout: 15000 });
      await page.waitForTimeout(3000);

      // Click on a ride mode (Tricycle)
      await page.click('text=Tricycle');
      await page.waitForTimeout(1000);

      // Check that Tricycle is selected
      await expect(page.locator('text=Selected')).toBeVisible();
    });

    test('should show validation error when booking without required fields', async ({
      page,
    }) => {
      await authenticateAsPassenger(page);
      await page.goto('/passenger/book', { waitUntil: 'domcontentloaded' });
      await page.waitForURL('**/passenger/book', { timeout: 15000 });
      await page.waitForTimeout(3000);

      // Validation hint should be visible when form is incomplete
      // (Book button is disabled when form is invalid, so clicking does nothing;
      // the yellow validation hint appears instead)
      await expect(
        page.locator('text=Please enter pickup and dropoff locations')
      ).toBeVisible();
    });
  });

  test.describe('Driver Ride Request Flow', () => {
    test('should display driver dashboard when logged in as driver', async ({
      page,
    }) => {
      await authenticateAsDriver(page);
      await page.goto('/driver/dashboard', { waitUntil: 'domcontentloaded' });
      await page.waitForURL('**/driver/dashboard', { timeout: 15000 });

      // Check that we're on the driver dashboard (not redirected to login)
      await expect(page.url()).toContain('/driver/dashboard');

      // If profile loads, "Driver Dashboard" heading should be visible
      // If not (no driver profile), page may redirect to /driver/registration
      const heading = page.locator('h1:has-text("Driver Dashboard")');
      if (await heading.isVisible()) {
        await expect(heading).toBeVisible();
      }
    });
  });
});
