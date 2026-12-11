// Feature #9: Ratings, History & Admin - E2E Tests
// Tests passenger ride history, ratings, and admin dashboard

import { test, expect } from '@playwright/test';

const API_BASE = 'http://localhost:8000/api/v1';
const AUTH_LOGIN = `${API_BASE}/auth/token/`;

// Test users (set up via backend/setup_test_data.py)
const ADMIN = { phone: '+639000000000', password: 'AdminPass123!' };
const PASSENGER = { phone: '+639171111111', password: 'TestPass123!' };
const DRIVER = { phone: '+639172222222', password: 'TestPass123!' };

// Helper: authenticate via API and set tokens in localStorage
async function authenticateViaAPI(page: any, phone: string, password: string) {
  const resp = await page.request.post(AUTH_LOGIN, {
    headers: { 'Content-Type': 'application/json' },
    data: { phone, password },
  });
  expect(resp.ok(), `Login API failed for ${phone}`).toBeTruthy();
  const data = await resp.json();
  const { access, refresh } = data;
  expect(access).toBeTruthy();
  expect(refresh).toBeTruthy();

  await page.addInitScript(
    ({ accessToken, refreshToken }: { accessToken: string; refreshToken: string }) => {
      localStorage.setItem('access_token', accessToken);
      localStorage.setItem('refresh_token', refreshToken);
    },
    { accessToken: access, refreshToken: refresh }
  );
}

test.describe('Feature #9: Ride History (Passenger)', () => {
  test.setTimeout(120000);

  test('should load ride history page and display completed rides', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(`PAGE ERROR: ${err.message}`));

    await authenticateViaAPI(page, PASSENGER.phone, PASSENGER.password);

    await page.goto('/passenger/history', { waitUntil: 'domcontentloaded' });
    await page.waitForURL('**/passenger/history', { timeout: 15000 });

    // Verify we're on the ride history page
    await expect(page.url()).toContain('/passenger/history');

    // Wait for page to load
    await page.waitForTimeout(3000);

    // Check page title
    await expect(page.locator('h1')).toContainText('Ride History');

    // Check ride history content
    await expect(page.locator('text=Tricycle')).toBeVisible();
    await expect(page.locator('text=Completed')).toBeVisible();
    await expect(page.locator('text=₱')).toBeVisible();

    // Check "Rate Ride" button for completed rides
    const rateButton = page.locator('button:has-text("Rate Ride")');
    if (await rateButton.count() > 0) {
      await expect(rateButton.first()).toBeVisible();
    }

    if (consoleErrors.length > 0) {
      console.log('Console errors:', consoleErrors);
    }
  });

  test('should rate a completed ride (passenger rates driver)', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await authenticateViaAPI(page, PASSENGER.phone, PASSENGER.password);

    await page.goto('/passenger/history', { waitUntil: 'domcontentloaded' });
    await page.waitForURL('**/passenger/history', { timeout: 15000 });
    await page.waitForTimeout(3000);

    // Click Rate Ride button on a completed ride
    const rateButton = page.locator('button:has-text("Rate Ride")');
    if (await rateButton.count() > 0) {
      await rateButton.first().click();
      await page.waitForTimeout(2000);

      // Check if rating modal appeared
      const modal = page.locator('text=Rate');
      if (await modal.count() > 0) {
        await expect(modal.first()).toBeVisible();

        // Select 5 stars
        await page.click('button >> text=★', { force: true });
        await page.waitForTimeout(500);

        // Enter comment
        await page.fill('textarea', 'Great ride!');
        await page.waitForTimeout(500);

        // Submit rating
        await page.click('button:has-text("Submit Rating")');
        await page.waitForTimeout(2000);
      }
    }

    if (consoleErrors.length > 0) {
      console.log('Console errors:', consoleErrors);
    }
  });
});

test.describe('Feature #9: Rate Passenger (Driver)', () => {
  test.setTimeout(120000);

  test('should rate a passenger via driver API endpoint', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await authenticateViaAPI(page, DRIVER.phone, DRIVER.password);

    // Use the API directly to rate a passenger
    // First, get the driver's rides to find a completed one
    const ridesResp = await page.request.get(`${API_BASE}/driver/rides/`, {
      headers: { Authorization: `Bearer ${await getAccessToken(DRIVER.phone, DRIVER.password)}` },
    });

    if (ridesResp.ok()) {
      const ridesData = await ridesResp.json();
      const rides = ridesData.rides || [];

      if (rides.length > 0) {
        const rideId = rides[0].id;

        // Rate the passenger
        const rateResp = await page.request.post(
          `${API_BASE}/driver/rides/${rideId}/rate-passenger/`,
          {
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${await getAccessToken(DRIVER.phone, DRIVER.password)}`,
            },
            data: { rating: 5, comment: 'Great passenger!' },
          }
        );
        expect(rateResp.ok(), `Rate passenger failed`).toBeTruthy();
        console.log(`Driver rated passenger for ride ${rideId}: ${rateResp.status()}`);
      }
    }

    if (consoleErrors.length > 0) {
      console.log('Console errors:', consoleErrors);
    }
  });
});

test.describe('Feature #9: Admin Dashboard', () => {
  test.setTimeout(120000);

  test('should load admin dashboard and display system metrics', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(`PAGE ERROR: ${err.message}`));

    await authenticateViaAPI(page, ADMIN.phone, ADMIN.password);

    await page.goto('/admin/dashboard', { waitUntil: 'domcontentloaded' });
    await page.waitForURL('**/admin/dashboard', { timeout: 15000 });

    // Verify we're on the admin dashboard
    await expect(page.url()).toContain('/admin/dashboard');

    // Wait for page to load
    await page.waitForTimeout(3000);

    // Check page title
    await expect(page.locator('h1')).toContainText('Admin Dashboard');

    // Check system metrics cards
    await expect(page.locator('text=Total Users')).toBeVisible();
    await expect(page.locator('text=Total Rides')).toBeVisible();
    await expect(page.locator('text=Total Revenue')).toBeVisible();
    await expect(page.locator('text=Active Surge Periods')).toBeVisible();

    // Check driver performance section
    await expect(page.locator('h3:has-text("Driver Performance")')).toBeVisible();

    // Check surge summary section
    await expect(page.locator('text=Surge Summary by Type')).toBeVisible();

    // Check pending accreditations section
    await expect(page.locator('h3:has-text("Pending Accreditations")')).toBeVisible();

    if (consoleErrors.length > 0) {
      console.log('Console errors:', consoleErrors);
    }
  });

  test('should display driver performance table', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await authenticateViaAPI(page, ADMIN.phone, ADMIN.password);

    await page.goto('/admin/dashboard', { waitUntil: 'domcontentloaded' });
    await page.waitForURL('**/admin/dashboard', { timeout: 15000 });
    await page.waitForTimeout(3000);

    // Check driver performance table
    const driverTable = page.locator('table');
    if (await driverTable.count() > 0) {
      await expect(driverTable.first()).toBeVisible();
      await expect(page.locator('th:has-text("Driver")')).toBeVisible();
      await expect(page.locator('th:has-text("Trips")')).toBeVisible();
      await expect(page.locator('th:has-text("Avg Rating")')).toBeVisible();
      await expect(page.locator('th:has-text("Earnings")')).toBeVisible();
    }

    if (consoleErrors.length > 0) {
      console.log('Console errors:', consoleErrors);
    }
  });
});

// Helper to get access token for API calls outside of page context
async function getAccessToken(phone: string, password: string): Promise<string> {
  const resp = await fetch(`${AUTH_LOGIN}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone, password }),
  });
  const data = await resp.json();
  return data.access || data.access_token;
}
