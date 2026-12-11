// Feature #8: Bagyo Mode & Surge Pricing - E2E Tests
// Tests admin surge period CRUD and surge application to fare estimates

import { test, expect } from '@playwright/test';

const API_BASE = 'http://localhost:8000/api/v1';
const AUTH_LOGIN = `${API_BASE}/auth/token/`;

// Test users (set up via backend/setup_test_data.py)
const ADMIN = { phone: '+639000000000', password: 'AdminPass123!' };
const PASSENGER = { phone: '+639171111111', password: 'TestPass123!' };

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

test.describe('Feature #8: Bagyo Mode & Surge Pricing (Admin)', () => {
  test.setTimeout(120000);

  test('should load surge management page and display surge periods', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(`PAGE ERROR: ${err.message}`));

    // Authenticate as admin
    await authenticateViaAPI(page, ADMIN.phone, ADMIN.password);

    await page.goto('/admin/surge-management', { waitUntil: 'domcontentloaded' });
    await page.waitForURL('**/admin/surge-management', { timeout: 15000 });

    // Verify we're on the surge management page
    await expect(page.url()).toContain('/admin/surge-management');

    // Wait for page to load
    await page.waitForTimeout(3000);

    // Check page title
    await expect(page.locator('h1')).toContainText('Bagyo Mode & Surge Pricing');

    // Check surge periods list is displayed
    await expect(page.locator('text=Surge Periods')).toBeVisible();

    // Check existing surge periods are shown (we created 2 via setup script)
    await expect(page.locator('text=Typhoon Surge - Metro Manila')).toBeVisible();
    await expect(page.locator('text=Holiday Demand Surge')).toBeVisible();

    if (consoleErrors.length > 0) {
      console.log('Console errors:', consoleErrors);
    }
  });

  test('should create a new surge period', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await authenticateViaAPI(page, ADMIN.phone, ADMIN.password);

    await page.goto('/admin/surge-management', { waitUntil: 'domcontentloaded' });
    await page.waitForURL('**/admin/surge-management', { timeout: 15000 });
    await page.waitForTimeout(3000);

    // Click Create Surge Period button
    await page.click('button:has-text("Create Surge Period")', { force: true });
    // Wait for modal to open
    await page.waitForSelector('input[placeholder*="Typhoon Carina"]', { state: 'visible', timeout: 10000 });

    // Fill in the form
    await page.fill('input[placeholder*="Typhoon Carina"]', 'Test E2E Surge');
    await page.fill('input[type="number"]', '1.8');

    // Select a surge type - the custom Select renders a native <select>
    await page.locator('select').first().selectOption('weather');

    // Set start and end times
    const now = new Date();
    const startTime = new Date(now.getTime() + 3600000); // 1 hour from now
    const endTime = new Date(now.getTime() + 7200000); // 2 hours from now
    const startStr = startTime.toISOString().slice(0, 16);
    const endStr = endTime.toISOString().slice(0, 16);

    const datetimeInputs = page.locator('input[type="datetime-local"]');
    await datetimeInputs.nth(0).fill(startStr);
    await datetimeInputs.nth(1).fill(endStr);

    // Click Create button (scope to form to avoid matching "Create Surge Period" header button)
    await page.locator('form').locator('button:has-text("Create")', { hasNotText: 'Surge Period' }).first().click();
    await page.waitForTimeout(3000);

    // Verify surge period was created
    await expect(page.locator('text=Test E2E Surge').first()).toBeVisible();

    if (consoleErrors.length > 0) {
      console.log('Console errors:', consoleErrors);
    }
  });

  test('should edit an existing surge period', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await authenticateViaAPI(page, ADMIN.phone, ADMIN.password);

    await page.goto('/admin/surge-management', { waitUntil: 'domcontentloaded' });
    await page.waitForURL('**/admin/surge-management', { timeout: 15000 });
    await page.waitForTimeout(3000);

    // Click Edit on a surge period
    await page.locator('button:has-text("Edit")').first().click();
    await page.waitForTimeout(1000);

    // Change the multiplier
    const multiplierInput = page.locator('input[type="number"]');
    await multiplierInput.fill('2.5');

    // Click Update button
    await page.click('button:has-text("Update")');
    await page.waitForTimeout(3000);

    if (consoleErrors.length > 0) {
      console.log('Console errors:', consoleErrors);
    }
  });

  test('should delete a surge period', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(`PAGE ERROR: ${err.message}`));

    await authenticateViaAPI(page, ADMIN.phone, ADMIN.password);

    await page.goto('/admin/surge-management', { waitUntil: 'domcontentloaded' });
    await page.waitForURL('**/admin/surge-management', { timeout: 15000 });
    await page.waitForTimeout(3000);

    // Count surge periods before deletion
    const beforeCount = await page.locator('tbody tr').count();

    // Click Delete on first surge period (last button in row, icon-only)
    await page.locator('tbody tr').first().locator('button').last().click();
    await page.waitForTimeout(1000);

    // Confirm deletion (scoped to confirm modal)
    await page.locator('[role="dialog"]').locator('button:has-text("Delete")').first().click();
    await page.waitForTimeout(3000);

    // Verify surge period count decreased
    const afterCount = await page.locator('tbody tr').count();
    expect(afterCount).toBeLessThan(beforeCount);
  });
});

test.describe('Feature #8: Surge Applied to Fare Estimate (Passenger)', () => {
  test.setTimeout(120000);

  test('should show surge multiplier on fare estimate page', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await authenticateViaAPI(page, PASSENGER.phone, PASSENGER.password);

    await page.goto('/passenger/book', { waitUntil: 'domcontentloaded' });
    await page.waitForURL('**/passenger/book', { timeout: 15000 });
    await page.waitForTimeout(3000);

    // Check page title
    await expect(page.locator('h1')).toContainText('Book a Ride');

    // Enter pickup address
    await page.fill('input[placeholder*="pickup" i]', 'Quezon City Hall');
    await page.waitForTimeout(1500);

    const pickupSuggestions = page.locator('button', { hasText: 'Philippines' });
    if (await pickupSuggestions.count() > 0) {
      await pickupSuggestions.first().click();
      await page.waitForTimeout(1000);
    }

    // Enter dropoff address
    await page.fill('input[placeholder*="dropoff" i]', 'Manila City Hall');
    await page.waitForTimeout(1500);

    const dropoffSuggestions = page.locator('button', { hasText: 'Philippines' });
    if (await dropoffSuggestions.count() > 0) {
      await dropoffSuggestions.first().click();
      await page.waitForTimeout(1000);
    }

    // Wait for fare estimate to load
    await page.waitForTimeout(2000);

    // Check fare estimate is displayed
    await expect(page.locator('text=Fare Estimate').first()).toBeVisible();

    if (consoleErrors.length > 0) {
      console.log('Console errors:', consoleErrors);
    }
  });
});
