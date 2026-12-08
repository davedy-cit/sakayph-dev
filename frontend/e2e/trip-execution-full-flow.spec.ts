// Comprehensive E2E Test: Full Trip Execution Flow (Feature #4)
// Simulates: Driver starts ride → Verify End Ride appears
//
// This test verifies the fix for the "Start Ride does not redirect" bug.
// Root cause: Double 'rides/' in URL path (api/v1/driver/rides/rides/:id/start/ instead of /api/v1/driver/rides/:id/start/)
//
// Pre-condition: A ride in MATCHED status exists with driver Juan Dela Cruz (+639081234567) assigned.
// Ride ID: 2bb75786-f7e7-4db0-b344-fc862fd68afa
// Pickup: MAN Truck and Bus Center, EDSA, Bahay Toro, Project 8, Quezon City (14.658204, 121.017080)
// Dropoff: Quezon Substation, Apolonio Samson, Balintawak, Quezon City (14.660873, 121.013097)

import { test, expect } from '@playwright/test';

const API_BASE = 'http://localhost:8000/api/v1';

const DRIVER_PHONE = '+639081234567';
const DRIVER_PASSWORD = 'testpass123';

// Pre-created ride in MATCHED status
const RIDE_ID = '2bb75786-f7e7-4db0-b344-fc862fd68afa';

async function authenticateAsDriver(page: any) {
  const resp = await page.request.post(`${API_BASE}/auth/token/`, {
    headers: { 'Content-Type': 'application/json' },
    data: { phone: DRIVER_PHONE, password: DRIVER_PASSWORD },
  });
  expect(resp.ok(), `Driver login failed: ${resp.status()}`).toBeTruthy();
  const data = await resp.json();
  const { access, refresh } = data;
  expect(access).toBeTruthy();

  await page.addInitScript(
    ({ accessToken, refreshToken }: { accessToken: string; refreshToken: string }) => {
      localStorage.setItem('access_token', accessToken);
      localStorage.setItem('refresh_token', refreshToken);
    },
    { accessToken: access, refreshToken: refresh }
  );

  return access;
}

test.describe('Full Trip Execution Flow - Start Ride (Feature #4)', () => {
  test.setTimeout(120000);

  test('driver clicks Start Ride and UI transitions to End Ride', async ({ page, browser }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(`PAGE ERROR: ${err.message}`));

    // Step 1: Authenticate as driver via API
    const driverContext = await browser.newContext();
    const driver = await driverContext.newPage();
    await authenticateAsDriver(driver);

    // Step 2: Navigate to driver ride tracking page
    console.log(`Navigating to /driver/rides/${RIDE_ID}`);
    await driver.goto(`/driver/rides/${RIDE_ID}`, { waitUntil: 'domcontentloaded' });
    await driver.waitForURL(`**/driver/rides/${RIDE_ID}`, { timeout: 15000 });

    // Wait for the ride to load
    await driver.waitForTimeout(3000);

    // Verify we're on the ride tracking page
    await expect(driver.url()).toContain(`/driver/rides/${RIDE_ID}`);

    // Step 3: Verify "Start Ride" button is visible (ride should be in matched status)
    const startRideButton = driver.getByRole('button', { name: /Start Ride/ });
    await expect(startRideButton).toBeVisible();

    console.log('Start Ride button is visible - ride is in MATCHED status');

    // Step 4: Click "Start Ride" button
    await startRideButton.click();

    // Wait for the ride to start (API call + state update)
    await driver.waitForTimeout(3000);

    // Step 5: Verify "End Ride" button now appears (status transitioned to ongoing)
    const endRideButton = driver.getByRole('button', { name: /End Ride/ });
    await expect(endRideButton).toBeVisible();

    // Verify the "Start Ride" button is no longer visible
    await expect(startRideButton).toBeHidden();

    console.log('SUCCESS: Start Ride → End Ride transition verified!');

    console.log('SUCCESS: Start Ride → End Ride transition verified!');

    if (consoleErrors.length > 0) {
      console.log('Console errors:', consoleErrors);
    }

    await driver.close();
    await driverContext.close();
  });
});
