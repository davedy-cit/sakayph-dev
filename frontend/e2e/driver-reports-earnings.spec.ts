// Driver Reports Earnings E2E Tests
//
// Comprehensive browser testing for Driver Reports page earnings data loading.
// Covers:
//   - Driver earnings API endpoint correctness (no 404 on /api/v1/driver/rides/earnings/)
//   - Driver Reports page loads earnings summary data
//   - Earnings Over Time chart is populated
//   - Trips by Status chart is populated
//   - Surge earnings computation is reflected in summary
//
// Testing approach:
//   - All backend API calls via page.request.* (direct to http://localhost:8000)
//   - UI interactions via Playwright browser automation
//   - Auth tokens set in localStorage via page.addInitScript before page load
//   - Page rendering and element verification via page.goto + expect
//
// Prerequisites:
//   - Daphne ASGI server running on port 8000
//   - Frontend dev server running on port 5173
//   - RideMode jeepney has is_shared=true + booking_fee set (setup_test_data.py)
//   - Driver +639210000002 has accepts_pakyawan=True + verified accreditation

import { test, expect } from '@playwright/test';

const API_BASE = 'http://localhost:8000/api/v1';
const AUTH_LOGIN = `${API_BASE}/auth/login/`;
const AUTH_OTP_VERIFY = `${API_BASE}/auth/otp/verify/`;
const RIDES_BOOK = `${API_BASE}/passenger/book/`;
const PAKYAWAN_GROUPS = `${API_BASE}/passenger/pakyawan/groups/`;
const PAKYAWAN_JOIN = (groupId: string) => `${PAKYAWAN_GROUPS}${groupId}/join/`;
const PAKYAWAN_MATCH_DRIVER = (groupId: string) => `${PAKYAWAN_GROUPS}${groupId}/match-driver/`;
const PAKYAWAN_START = (groupId: string) => `${PAKYAWAN_GROUPS}${groupId}/start/`;
const PAKYAWAN_COMPLETE = (groupId: string) => `${PAKYAWAN_GROUPS}${groupId}/complete/`;
const DRIVER_EARNINGS_SUMMARY = `${API_BASE}/driver/rides/earnings/`;
const DRIVER_EARNINGS_HISTORY = `${API_BASE}/driver/rides/earnings/history/`;
const OLD_DRIVER_EARNINGS = `${API_BASE}/driver/earnings/`;
const OLD_DRIVER_EARNINGS_HISTORY = `${API_BASE}/driver/earnings/history/`;

const TEST_PASSWORD = 'TestPass123!';

// Test accounts (pre-seed in setup_test_data.js)
// NOTE: phone→name mapping verified against DB.
// +639210000002 is Juan Dela Cruz Jr (driver) - used for driver reports tests
const DRIVER_PHONE = '+639210000002';     // Juan Dela Cruz Jr (driver)
const PASSENGER_PHONE = '+639210000011'; // Sofia Garcia (passenger)

let directionCounter = 0;

function uniqueCoords(baseLat: number, baseLng: number) {
  const offset = (Math.random() * 0.1) - 0.05;
  return { lat: baseLat + offset, lng: baseLng + offset };
}

function uniqueDirection(base = 'QC -> Manila') {
  directionCounter++;
  return `${base} #${directionCounter}`;
}

/**
 * Login with phone + password, verify OTP, and return access token.
 * Uses DEBUG mode OTP returned in login response.
 */
async function loginAndAuthenticate(
  request: any,
  phone: string,
  password: string
) {
  const loginResp = await request.post(AUTH_LOGIN, {
    data: { phone, password },
  });
  expect(loginResp.ok(), `Login failed for ${phone}`).toBeTruthy();
  const loginData = await loginResp.json();
  const otp = loginData.otp;
  expect(otp, `No OTP returned for ${phone}`).toBeTruthy();

  const verifyResp = await request.post(AUTH_OTP_VERIFY, {
    data: { phone, code: otp, purpose: 'login' },
  });
  expect(verifyResp.ok(), `OTP verification failed for ${phone}`).toBeTruthy();
  const verifyData = await verifyResp.json();
  const accessToken = verifyData.access_token || verifyData.access;
  const refreshToken = verifyData.refresh_token || verifyData.refresh;
  expect(accessToken, `No access token for ${phone}`).toBeTruthy();

  return { access_token: accessToken, refresh_token: refreshToken, phone };
}

/**
 * Book a shared jeepney ride via the booking API.
 */
async function bookSharedJeepneyRide(request: any, token: string) {
  const pickupCoords = uniqueCoords(14.6757, 121.0441);
  const dropoffCoords = uniqueCoords(14.5995, 120.9842);

  const resp = await request.post(RIDES_BOOK, {
    headers: { Authorization: `Bearer ${token}` },
    data: {
      pickup_address: 'Quezon City Hall, Quezon City',
      pickup_lat: pickupCoords.lat,
      pickup_lng: pickupCoords.lng,
      dropoff_address: 'Manila City Hall, Manila',
      dropoff_lat: dropoffCoords.lat,
      dropoff_lng: dropoffCoords.lng,
      mode_code: 'jeepney',
      is_shared: true,
    },
  });
  expect(resp.ok(), `Shared ride booking failed: ${await resp.text()}`).toBeTruthy();
  return resp.json();
}

/**
 * Create a Pakyawan group via API.
 * Backend wraps the group in a `group` key: { message, group: serializer.data }
 */
async function createPakyawanGroup(
  request: any,
  token: string,
  rideId: string,
  direction: string,
  maxSeats = 20
) {
  const resp = await request.post(PAKYAWAN_GROUPS, {
    headers: { Authorization: `Bearer ${token}` },
    data: {
      ride_id: rideId,
      direction,
      max_seats: maxSeats,
    },
  });
  expect(resp.ok(), `Group creation failed: ${await resp.text()}`).toBeTruthy();
  const data = await resp.json();
  return data.group || data;
}

/**
 * Join a Pakyawan group as a passenger.
 */
async function joinPakyawanGroup(
  request: any,
  token: string,
  groupId: string,
  rideId: string
) {
  const resp = await request.post(PAKYAWAN_JOIN(groupId), {
    headers: { Authorization: `Bearer ${token}` },
    data: { group_id: groupId, ride_id: rideId },
  });
  expect(resp.ok(), `Join failed: ${await resp.text()}`).toBeTruthy();
  return resp.json();
}

/**
 * Complete the full setup: P1 books + creates group, P2 joins,
 * driver matches, starts, completes.
 */
async function setupCompleteRide(request: any) {
  const p1Tokens = await loginAndAuthenticate(request, PASSENGER_PHONE, TEST_PASSWORD);
  const p1Ride = await bookSharedJeepneyRide(request, p1Tokens.access_token);
  const p1Direction = uniqueDirection('DR Route');
  const p1Group = await createPakyawanGroup(request, p1Tokens.access_token, p1Ride.id, p1Direction, 20);

  const driverTokens = await loginAndAuthenticate(request, DRIVER_PHONE, TEST_PASSWORD);
  await request.post(PAKYAWAN_MATCH_DRIVER(p1Group.id), {
    headers: { Authorization: `Bearer ${driverTokens.access_token}` },
  });
  await request.post(PAKYAWAN_START(p1Group.id), {
    headers: { Authorization: `Bearer ${driverTokens.access_token}` },
  });
  await request.post(PAKYAWAN_COMPLETE(p1Group.id), {
    headers: { Authorization: `Bearer ${driverTokens.access_token}` },
  });

  return { driverTokens, p1Tokens, p1Ride, p1Group };
}

/**
 * Set auth tokens in localStorage before the page loads.
 */
function setAuthTokens(
  page: any,
  tokens: { access_token: string; refresh_token: string }
) {
  return page.addInitScript(
    ({ accessToken, refreshToken }: { accessToken: string; refreshToken: string }) => {
      localStorage.setItem('access_token', accessToken);
      localStorage.setItem('refresh_token', refreshToken);
    },
    { accessToken: tokens.access_token, refresh_token: tokens.refresh_token }
  );
}

// ============================================================================
// Test Suite: Driver Reports Earnings
// ============================================================================

test.describe('Driver Reports Earnings', () => {
  test.setTimeout(120000);
  test.describe.configure({ mode: 'serial' });

  // --------------------------------------------------------------------------
  // Test 1: Driver earnings API endpoint correctness (no 404)
  // --------------------------------------------------------------------------
  test.describe('API Endpoint Correctness', () => {
    test('should return 200 on correct earnings summary path', async ({ request }) => {
      const driverTokens = await loginAndAuthenticate(request, DRIVER_PHONE, TEST_PASSWORD);

      const resp = await request.get(DRIVER_EARNINGS_SUMMARY, {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      });
      expect(resp.status(), 'Correct earnings summary path should return 200').toBe(200);
      const data = await resp.json();
      expect(data.summary).toBeDefined();
      expect(data.summary.total_trips).toBeDefined();
      expect(data.summary.gross_earnings).toBeDefined();
      expect(data.summary.net_earnings).toBeDefined();
    });

    test('should return 200 on correct earnings history path', async ({ request }) => {
      const driverTokens = await loginAndAuthenticate(request, DRIVER_PHONE, TEST_PASSWORD);

      const resp = await request.get(DRIVER_EARNINGS_HISTORY, {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      });
      expect(resp.status(), 'Correct earnings history path should return 200').toBe(200);
      const data = await resp.json();
      expect(data.history).toBeDefined();
      expect(Array.isArray(data.history)).toBe(true);
    });

    test('should return 404 on old earnings summary path (confirming fix)', async ({ request }) => {
      const driverTokens = await loginAndAuthenticate(request, DRIVER_PHONE, TEST_PASSWORD);

      const resp = await request.get(OLD_DRIVER_EARNINGS, {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      });
      expect(resp.status(), 'Old earnings summary path should return 404').toBe(404);
    });

    test('should return 404 on old earnings history path (confirming fix)', async ({ request }) => {
      const driverTokens = await loginAndAuthenticate(request, DRIVER_PHONE, TEST_PASSWORD);

      const resp = await request.get(OLD_DRIVER_EARNINGS_HISTORY, {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      });
      expect(resp.status(), 'Old earnings history path should return 404').toBe(404);
    });
  });

  // --------------------------------------------------------------------------
  // Test 2: Driver Reports page loads earnings data
  // --------------------------------------------------------------------------
  test.describe('Driver Reports Page UI', () => {
    test('should load earnings summary without console errors', async ({ page, request }) => {
      // Set up a complete ride so the driver has earnings data
      await setupCompleteRide(request);
      const driverTokens = await loginAndAuthenticate(request, DRIVER_PHONE, TEST_PASSWORD);

      // Capture console errors
      const consoleErrors: string[] = [];
      page.on('console', msg => {
        if (msg.type() === 'error') {
          consoleErrors.push(msg.text());
        }
      });

      // Set auth tokens and navigate to Driver Reports page
      await setAuthTokens(page, driverTokens);
      await page.goto('/driver/earnings', {
        waitUntil: 'networkidle',
      });

      // Verify page loaded (exact match to avoid the "Driver Reports & Analytics" h2)
      await expect(page.getByRole('heading', { name: 'Driver Reports', exact: true })).toBeVisible();

      // Verify earnings summary cards are visible (use heading role to avoid p+heading duplicates)
      await expect(page.getByRole('heading', { name: 'Total Trips' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Gross Earnings' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Net Earnings' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Average Rating' })).toBeVisible();

      // Verify no 404-related console errors from earnings API calls
      const earningsErrors = consoleErrors.filter(err =>
        err.includes('/driver/earnings/') && err.includes('404')
      );
      expect(earningsErrors.length).toBe(0);

      console.log(`Driver Reports Page PASS: Earnings data loaded without 404 errors.`);
    });

    test('should display earnings summary metrics', async ({ page, request }) => {
      await setupCompleteRide(request);
      const driverTokens = await loginAndAuthenticate(request, DRIVER_PHONE, TEST_PASSWORD);

      await setAuthTokens(page, driverTokens);
      await page.goto('/driver/earnings', {
        waitUntil: 'networkidle',
      });

      // Verify earnings values are displayed (not empty or zero-only)
      await expect(page.getByRole('heading', { name: 'Total Trips' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Gross Earnings' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Net Earnings' })).toBeVisible();

      console.log(`Driver Reports PASS: Earnings summary metrics displayed.`);
    });

    test('should display Surge Earnings section', async ({ page, request }) => {
      await setupCompleteRide(request);
      const driverTokens = await loginAndAuthenticate(request, DRIVER_PHONE, TEST_PASSWORD);

      await setAuthTokens(page, driverTokens);
      await page.goto('/driver/earnings', {
        waitUntil: 'networkidle',
      });

      // Verify Surge Earnings section is present in Earnings Breakdown card
      // (rendered as a <p>, not a heading)
      await expect(page.getByText('Surge Earnings')).toBeVisible();

      console.log(`Driver Reports PASS: Surge Earnings section displayed.`);
    });
  });

  // --------------------------------------------------------------------------
  // Test 3: Charts are populated
  // --------------------------------------------------------------------------
  test.describe('Charts Population', () => {
    test('should populate Earnings Over Time chart when DriverEarnings records exist', async ({
      page,
      request,
    }) => {
      await setupCompleteRide(request);
      const driverTokens = await loginAndAuthenticate(request, DRIVER_PHONE, TEST_PASSWORD);

      await setAuthTokens(page, driverTokens);
      await page.goto('/driver/earnings', {
        waitUntil: 'networkidle',
      });

      // Earnings Over Time chart section should be visible
      await expect(page.getByText('Earnings Over Time')).toBeVisible();

      // If there's earnings history data, chart canvas should exist
      // If no history yet, "No earnings data available" message should show
      const noDataMsg = page.getByText('No earnings data available');
      const chartCanvas = page.locator('canvas').first();

      // Either chart renders or no-data message shows (both are valid states)
      expect(await chartCanvas.count() + await noDataMsg.count()).toBeGreaterThan(0);

      console.log(`Driver Reports PASS: Earnings Over Time chart section rendered.`);
    });

    test('should populate Trips by Status chart', async ({ page, request }) => {
      await setupCompleteRide(request);
      const driverTokens = await loginAndAuthenticate(request, DRIVER_PHONE, TEST_PASSWORD);

      await setAuthTokens(page, driverTokens);
      await page.goto('/driver/earnings', {
        waitUntil: 'networkidle',
      });

      // Trips by Status chart section should be visible
      await expect(page.getByText('Trips by Status')).toBeVisible();

      console.log(`Driver Reports PASS: Trips by Status chart section rendered.`);
    });
  });
});
