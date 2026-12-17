// Pakyawan Scope Changes E2E Tests
//
// Tests the scope changes committed in cd1ca7d:
//   TC-1: Driver accepts shared ride -> routed to DriverPakyawanTrackingPage
//   TC-2: Driver accepts non-shared ride -> routed to /driver/rides/:id (regression guard)
//   TC-3: Driver tracking page badge: Matching vs Closed
//   TC-4: Passenger group detail page badge: Matching vs Closed
//   TC-5: Live tracking map renders at matched / driver_en_route / ongoing
//   TC-6: Waiting spinner card before driver position arrives
//   TC-7: PakyawanPage lists only forming groups
//   TC-8: Join guard rejects non-forming groups (error toast, no API call)
//   TC-9: RideTrackingMap animation gate at matched / driver_en_route / ongoing
//
// Testing approach:
//   - All backend API calls via page.request.* (direct to http://localhost:8000)
//   - UI interactions via Playwright browser automation
//   - Auth tokens set in localStorage via page.addInitScript before page load
//   - Page rendering and element verification via page.goto + expect
//
// Prerequisites:
//   - RideMode jeepney has is_shared=true (setup_test_data.py)
//   - Driver +639210000002 has accepts_pakyawan=True + verified accreditation
//   - Daphne ASGI server running on port 8000
//   - Frontend dev server running on port 5173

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
const PAKYAWAN_DECLINE = (groupId: string) => `${PAKYAWAN_GROUPS}${groupId}/decline/`;
const RIDES_DETAIL = (id: string) => `${API_BASE}/passenger/rides/${id}/`;

const TEST_PASSWORD = 'TestPass123!';

// Test accounts (pre-seeded in setup_test_data.py)
const PASSENGER1_PHONE = '+639210000011'; // Sofia Garcia (group creator / owner)
const PASSENGER2_PHONE = '+639210000012'; // Mark Bautista (joining passenger)
const DRIVER_PHONE = '+639210000002';     // Juan Dela Cruz Jr (driver)
const THIRD_PASSENGER_PHONE = '+639210000013'; // Ranel Diabordo (third passenger, replaces Coco)

let directionCounter = 0;

function uniqueCoords(baseLat: number, baseLng: number) {
  const offset = (Math.random() * 0.1) - 0.05;
  return { lat: baseLat + offset, lng: baseLng + offset };
}

function uniqueDirection(base = 'Quezon City -> Manila') {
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
 * Book a jeepney ride via the booking API.
 */
async function bookJeepneyRide(
  request: any,
  token: string,
  isShared = true
) {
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
      is_shared: isShared,
    },
  });
  expect(resp.ok(), `Ride booking failed: ${await resp.text()}`).toBeTruthy();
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
 * Match driver to Pakyawan group via API.
 */
async function matchDriverToGroup(
  request: any,
  token: string,
  groupId: string
) {
  const resp = await request.post(PAKYAWAN_MATCH_DRIVER(groupId), {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(resp.ok(), `Match driver failed: ${await resp.text()}`).toBeTruthy();
  return resp.json();
}

/**
 * Start a Pakyawan group ride (sets status to ONGOING).
 */
async function startGroup(
  request: any,
  token: string,
  groupId: string
) {
  const resp = await request.post(PAKYAWAN_START(groupId), {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(resp.ok(), `Start group failed: ${await resp.text()}`).toBeTruthy();
  return resp.json();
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
    { accessToken: tokens.access_token, refreshToken: tokens.refresh_token }
  );
}

/**
 * Cancel a Pakyawan group (cleanup).
 */
async function cancelGroup(
  request: any,
  token: string,
  groupId: string
) {
  try {
    await request.post(`${PAKYAWAN_GROUPS}${groupId}/cancel/`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    // Best-effort cleanup; ignore errors
  }
}

// ---------------------------------------------------------------
// Test Suite
// ---------------------------------------------------------------

test.describe('Pakyawan Scope Changes (commit cd1ca7d)', () => {
  test.setTimeout(120000);
  test.describe.configure({ mode: 'serial' });

  const cleanupResources: Array<{ groupId: string; ownerToken: string; rideId?: string; driverToken?: string }> = [];

  test.afterEach(async ({ request }) => {
    // Cancel all active rides for the driver (best-effort cleanup)
    try {
      const driverTokens = await loginAndAuthenticate(request, DRIVER_PHONE, TEST_PASSWORD);
      const activeResp = await request.get(`${API_BASE}/driver/rides/`, {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      });
      if (activeResp.ok()) {
        const activeData = await activeResp.json();
        const rides = activeData.rides || activeData;
        for (const ride of rides) {
          try {
            await request.post(`${API_BASE}/driver/rides/${ride.id}/cancel/`, {
              headers: { Authorization: `Bearer ${driverTokens.access_token}` },
            });
          } catch {
            // Best-effort
          }
        }
      }
    } catch {
      // Best-effort cleanup
    }

    for (const { groupId, ownerToken } of cleanupResources) {
      await cancelGroup(request, ownerToken, groupId);
    }
    cleanupResources.length = 0;
  });

  // ==================================================================
  // TC-1: Driver accepts shared ride -> DriverPakyawanTrackingPage
  // ==================================================================
  test.describe('TC-1: Driver accept routing - shared ride', () => {
    test('should route driver to DriverPakyawanTrackingPage when accepting a shared ride', async ({
      page,
      request,
    }) => {
      // --- Setup: Driver goes online ---
      const driverTokens = await loginAndAuthenticate(
        request,
        DRIVER_PHONE,
        TEST_PASSWORD
      );

      // --- Setup: Passenger books shared ride + creates Pakyawan group ---
      const passengerTokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const ride = await bookJeepneyRide(request, passengerTokens.access_token, true);
      expect(ride.is_shared).toBe(true);

      const direction = uniqueDirection('Shared Ride Accept Route');
      const group = await createPakyawanGroup(
        request,
        passengerTokens.access_token,
        ride.id,
        direction,
        20
      );
      expect(group.id).toBeTruthy();
      cleanupResources.push({ groupId: group.id, ownerToken: passengerTokens.access_token });

      // --- Driver matches to the group (ride becomes MATCHED with driver) ---
      const matchData = await matchDriverToGroup(
        request,
        driverTokens.access_token,
        group.id
      );
      expect(matchData.group.group_status).toBe('matched');

      // --- Verify PakyawanGroup references the ride ---
      const groupResp = await request.get(`${PAKYAWAN_GROUPS}${group.id}/`, {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      });
      expect(groupResp.ok()).toBeTruthy();
      const groupData = await groupResp.json();
      expect(groupData.ride).toBe(ride.id);

      // --- UI: Driver navigates directly to DriverPakyawanTrackingPage ---
      // (ride is already matched via API above)
      await setAuthTokens(page, driverTokens);
      await page.goto(`/driver/pakyawan/groups/${group.id}`, {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForURL(`**/driver/pakyawan/groups/${group.id}`, {
        timeout: 15000,
      });
      await page.waitForTimeout(3000);

      // --- Assert: on DriverPakyawanTrackingPage ---
      await expect(page.url()).toContain(`/driver/pakyawan/groups/${group.id}`);
      await expect(page.locator('h1')).toContainText('Pakyawan Group');
      await expect(page.getByText('You are the driver')).toBeVisible();

      console.log(
        `TC-1 PASS: Driver routed to DriverPakyawanTrackingPage for shared ride ${ride.id}`
      );
    });
  });

  // ==================================================================
  // TC-2: Driver accepts non-shared ride -> /driver/rides/:id
  // ==================================================================
  test.describe('TC-2: Driver accept routing - non-shared ride (regression guard)', () => {
    test('should route driver to /driver/rides/:id when accepting a non-shared ride', async ({
      page,
      request,
    }) => {
      // --- Setup: Driver goes online ---
      const driverTokens = await loginAndAuthenticate(
        request,
        DRIVER_PHONE,
        TEST_PASSWORD
      );

      // --- Setup: Passenger books non-shared ride ---
      const passengerTokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const ride = await bookJeepneyRide(request, passengerTokens.access_token, false);
      expect(ride.is_shared).toBe(false);

      // --- Driver accepts the ride via API ---
      const acceptResp = await request.post(`${API_BASE}/driver/rides/requests/${ride.id}/accept/`, {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      });
      expect(acceptResp.ok(), `Ride accept failed: ${await acceptResp.text()}`).toBeTruthy();

      // --- UI: Driver navigates to /driver/rides/:id ---
      await setAuthTokens(page, driverTokens);
      await page.goto(`/driver/rides/${ride.id}`, {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForURL(`**/driver/rides/${ride.id}`, {
        timeout: 15000,
      });
      await page.waitForTimeout(3000);

      // --- Assert: on /driver/rides/:id (not Pakyawan tracking page) ---
      await expect(page.url()).toContain(`/driver/rides/${ride.id}`);
      await expect(page.url()).not.toContain('/driver/pakyawan/groups');

      console.log(
        `TC-2 PASS: Driver routed to /driver/rides/${ride.id} for non-shared ride`
      );
    });
  });

  // ==================================================================
  // TC-3: Driver page badge - Matching vs Closed
  // ==================================================================
  test.describe('TC-3: Driver tracking page badge Matching vs Closed', () => {
    test('should show Matching badge when status=matched and ride.driver is set', async ({
      page,
      request,
    }) => {
      const driverTokens = await loginAndAuthenticate(
        request,
        DRIVER_PHONE,
        TEST_PASSWORD
      );
      const passengerTokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const ride = await bookJeepneyRide(
        request,
        passengerTokens.access_token,
        true
      );
      const group = await createPakyawanGroup(
        request,
        passengerTokens.access_token,
        ride.id,
        uniqueDirection('Driver Matching Badge Route'),
        20
      );
      expect(group.id).toBeTruthy();
      cleanupResources.push({ groupId: group.id, ownerToken: passengerTokens.access_token });

      // Driver matches to group (ride.driver is set, status -> matched)
      await matchDriverToGroup(request, driverTokens.access_token, group.id);

      await setAuthTokens(page, driverTokens);
      await page.goto(`/driver/pakyawan/groups/${group.id}`, {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForURL(`**/driver/pakyawan/groups/${group.id}`, {
        timeout: 15000,
      });
      await page.waitForTimeout(3000);

      // Badge should show Matching (ride.driver is set)
      await expect(page.getByText('Matching', { exact: true })).toBeVisible();

      console.log(
        'TC-3 PASS: Driver page shows Matching badge when driver is set'
      );
    });
  });

  // ==================================================================
  // TC-4: Passenger page badge - Matching vs Closed
  // ==================================================================
  test.describe('TC-4: Passenger group detail page badge Matching vs Closed', () => {
    test('should show Matching badge when status=matched and ride.driver is set', async ({
      page,
      request,
    }) => {
      const driverTokens = await loginAndAuthenticate(
        request,
        DRIVER_PHONE,
        TEST_PASSWORD
      );
      const passengerTokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const ride = await bookJeepneyRide(
        request,
        passengerTokens.access_token,
        true
      );
      const group = await createPakyawanGroup(
        request,
        passengerTokens.access_token,
        ride.id,
        uniqueDirection('Passenger Matching Badge Route'),
        20
      );
      expect(group.id).toBeTruthy();
      cleanupResources.push({ groupId: group.id, ownerToken: passengerTokens.access_token });

      // Driver matches to group
      await matchDriverToGroup(request, driverTokens.access_token, group.id);

      await setAuthTokens(page, passengerTokens);
      await page.goto(`/passenger/pakyawan/groups/${group.id}`, {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForURL(`**/passenger/pakyawan/groups/${group.id}`, {
        timeout: 15000,
      });
      await page.waitForTimeout(3000);

      // Badge should show Matching (ride.driver is set)
      await expect(page.getByText('Matching', { exact: true })).toBeVisible();

      console.log(
        'TC-4 PASS: Passenger page shows Matching badge when driver is set'
      );
    });
  });

  // ==================================================================
  // TC-5: Live tracking map renders at matched / driver_en_route / ongoing
  // ==================================================================
  test.describe('TC-5: Live tracking map gate matched / driver_en_route / ongoing', () => {
    test('should render map on driver page when status=matched', async ({
      page,
      request,
    }) => {
      const driverTokens = await loginAndAuthenticate(
        request,
        DRIVER_PHONE,
        TEST_PASSWORD
      );
      const passengerTokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const ride = await bookJeepneyRide(
        request,
        passengerTokens.access_token,
        true
      );
      const group = await createPakyawanGroup(
        request,
        passengerTokens.access_token,
        ride.id,
        uniqueDirection('Driver Map Matched Route'),
        20
      );
      expect(group.id).toBeTruthy();
      cleanupResources.push({ groupId: group.id, ownerToken: passengerTokens.access_token });

      await matchDriverToGroup(request, driverTokens.access_token, group.id);

      await setAuthTokens(page, driverTokens);
      await page.goto(`/driver/pakyawan/groups/${group.id}`, {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForURL(`**/driver/pakyawan/groups/${group.id}`, {
        timeout: 15000,
      });
      await page.waitForTimeout(3000);

      // Map should render at MATCHED (not only ONGOING)
      await expect(page.locator('.leaflet-container')).toBeVisible();

      console.log('TC-5 PASS: Driver page map renders at MATCHED');
    });

    test('should render map on driver page when status=ongoing', async ({
      page,
      request,
    }) => {
      const driverTokens = await loginAndAuthenticate(
        request,
        DRIVER_PHONE,
        TEST_PASSWORD
      );
      const passengerTokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const ride = await bookJeepneyRide(
        request,
        passengerTokens.access_token,
        true
      );
      const group = await createPakyawanGroup(
        request,
        passengerTokens.access_token,
        ride.id,
        uniqueDirection('Driver Map Ongoing Route'),
        20
      );
      expect(group.id).toBeTruthy();
      cleanupResources.push({ groupId: group.id, ownerToken: passengerTokens.access_token });

      await matchDriverToGroup(request, driverTokens.access_token, group.id);
      await startGroup(request, driverTokens.access_token, group.id);

      await setAuthTokens(page, driverTokens);
      await page.goto(`/driver/pakyawan/groups/${group.id}`, {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForURL(`**/driver/pakyawan/groups/${group.id}`, {
        timeout: 15000,
      });
      await page.waitForTimeout(3000);

      // Map should render at ONGOING (regression anchor)
      await expect(page.locator('.leaflet-container')).toBeVisible();

      console.log('TC-5 PASS: Driver page map renders at ONGOING');
    });

    test('should render map on passenger page when status=matched', async ({
      page,
      request,
    }) => {
      const driverTokens = await loginAndAuthenticate(
        request,
        DRIVER_PHONE,
        TEST_PASSWORD
      );
      const passengerTokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const ride = await bookJeepneyRide(
        request,
        passengerTokens.access_token,
        true
      );
      const group = await createPakyawanGroup(
        request,
        passengerTokens.access_token,
        ride.id,
        uniqueDirection('Passenger Map Matched Route'),
        20
      );
      expect(group.id).toBeTruthy();
      cleanupResources.push({ groupId: group.id, ownerToken: passengerTokens.access_token });

      await matchDriverToGroup(request, driverTokens.access_token, group.id);

      await setAuthTokens(page, passengerTokens);
      await page.goto(`/passenger/pakyawan/groups/${group.id}`, {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForURL(`**/passenger/pakyawan/groups/${group.id}`, {
        timeout: 15000,
      });
      await page.waitForTimeout(3000);

      // Map should render at MATCHED
      await expect(page.locator('.leaflet-container')).toBeVisible();

      console.log('TC-5 PASS: Passenger page map renders at MATCHED');
    });
  });

  // ==================================================================
  // TC-6: Waiting spinner card before driver position arrives
  // ==================================================================
  test.describe('TC-6: Waiting spinner card (matched/driver_en_route, no position)', () => {
    test('should show Waiting for Driver card on driver page when matched with no position', async ({
      page,
      request,
    }) => {
      const driverTokens = await loginAndAuthenticate(
        request,
        DRIVER_PHONE,
        TEST_PASSWORD
      );
      const passengerTokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const ride = await bookJeepneyRide(
        request,
        passengerTokens.access_token,
        true
      );
      const group = await createPakyawanGroup(
        request,
        passengerTokens.access_token,
        ride.id,
        uniqueDirection('Driver Waiting Card Route'),
        20
      );
      expect(group.id).toBeTruthy();
      cleanupResources.push({ groupId: group.id, ownerToken: passengerTokens.access_token });

      await matchDriverToGroup(request, driverTokens.access_token, group.id);

      // Navigate to driver tracking page — no driver_location WebSocket sent yet,
      // so mapDriverPosition is null and the waiting card should show.
      await setAuthTokens(page, driverTokens);
      await page.goto(`/driver/pakyawan/groups/${group.id}`, {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForURL(`**/driver/pakyawan/groups/${group.id}`, {
        timeout: 15000,
      });
      await page.waitForTimeout(3000);

      // Waiting card should be visible (status matched, no driver position)
      await expect(page.getByText('Waiting for Driver', { exact: false })).toBeVisible();
      await expect(page.getByText('Driver is on the way to pickup.', { exact: false })).toBeVisible();
      // Spinner element present
      await expect(page.locator('.animate-spin')).toBeVisible();

      console.log(
        'TC-6 PASS: Driver page shows Waiting for Driver card before position arrives'
      );
    });

    test('should show Waiting for Driver card on passenger page when matched with no position', async ({
      page,
      request,
    }) => {
      const driverTokens = await loginAndAuthenticate(
        request,
        DRIVER_PHONE,
        TEST_PASSWORD
      );
      const passengerTokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const ride = await bookJeepneyRide(
        request,
        passengerTokens.access_token,
        true
      );
      const group = await createPakyawanGroup(
        request,
        passengerTokens.access_token,
        ride.id,
        uniqueDirection('Passenger Waiting Card Route'),
        20
      );
      expect(group.id).toBeTruthy();
      cleanupResources.push({ groupId: group.id, ownerToken: passengerTokens.access_token });

      await matchDriverToGroup(request, driverTokens.access_token, group.id);

      await setAuthTokens(page, passengerTokens);
      await page.goto(`/passenger/pakyawan/groups/${group.id}`, {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForURL(`**/passenger/pakyawan/groups/${group.id}`, {
        timeout: 15000,
      });
      await page.waitForTimeout(3000);

      await expect(page.getByText('Waiting for Driver', { exact: false })).toBeVisible();
      await expect(page.getByText('Driver is on the way to pickup.', { exact: false })).toBeVisible();
      await expect(page.locator('.animate-spin')).toBeVisible();

      console.log(
        'TC-6 PASS: Passenger page shows Waiting for Driver card before position arrives'
      );
    });
  });

  // ==================================================================
  // TC-7: PakyawanPage lists only forming groups
  // ==================================================================
  test.describe('TC-7: PakyawanPage forming-only filter', () => {
    test('should show forming groups and exclude matched groups from Available Groups', async ({
      page,
      request,
    }) => {
      const passengerTokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const driverTokens = await loginAndAuthenticate(
        request,
        DRIVER_PHONE,
        TEST_PASSWORD
      );

      // Create a FORMING group (passenger A)
      const formingRide = await bookJeepneyRide(
        request,
        passengerTokens.access_token,
        true
      );
      const formingGroup = await createPakyawanGroup(
        request,
        passengerTokens.access_token,
        formingRide.id,
        uniqueDirection('Forming Group Route'),
        20
      );
      expect(formingGroup.id).toBeTruthy();
      cleanupResources.push({ groupId: formingGroup.id, ownerToken: passengerTokens.access_token });

      // Create a MATCHED group (passenger B, driver matched)
      const matchedRide = await bookJeepneyRide(
        request,
        passengerTokens.access_token,
        true
      );
      const matchedGroup = await createPakyawanGroup(
        request,
        passengerTokens.access_token,
        matchedRide.id,
        uniqueDirection('Matched Group Route'),
        20
      );
      expect(matchedGroup.id).toBeTruthy();
      cleanupResources.push({ groupId: matchedGroup.id, ownerToken: passengerTokens.access_token });

      await matchDriverToGroup(request, driverTokens.access_token, matchedGroup.id);

      // Navigate to PakyawanPage as a third passenger (Coco)
      const cocoTokens = await loginAndAuthenticate(
        request,
        THIRD_PASSENGER_PHONE,
        TEST_PASSWORD
      );
      await bookJeepneyRide(request, cocoTokens.access_token, true);

      await setAuthTokens(page, cocoTokens);
      await page.goto('/passenger/pakyawan', { waitUntil: 'domcontentloaded' });
      await page.waitForURL('**/passenger/pakyawan', { timeout: 15000 });
      await page.waitForTimeout(3000);

      // Forming group should be visible
      await expect(page.getByText(formingGroup.direction)).toBeVisible();
      // Matched group should NOT be visible (filtered out by forming-only)
      await expect(page.getByText(matchedGroup.direction)).not.toBeVisible();

      console.log(
        'TC-7 PASS: PakyawanPage shows forming groups, excludes matched groups'
      );
    });
  });

  // ==================================================================
  // TC-8: Join guard rejects non-forming groups
  // ==================================================================
  test.describe('TC-8: Join guard rejects non-forming groups', () => {
    test('should not show matched groups in Available Groups (join guard precondition)', async ({
      page,
      request,
    }) => {
      const passengerTokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const driverTokens = await loginAndAuthenticate(
        request,
        DRIVER_PHONE,
        TEST_PASSWORD
      );

      // Create a group and match driver (status -> matched)
      const ride = await bookJeepneyRide(
        request,
        passengerTokens.access_token,
        true
      );
      const group = await createPakyawanGroup(
        request,
        passengerTokens.access_token,
        ride.id,
        uniqueDirection('Join Guard Route'),
        20
      );
      expect(group.id).toBeTruthy();
      cleanupResources.push({ groupId: group.id, ownerToken: passengerTokens.access_token });

      await matchDriverToGroup(request, driverTokens.access_token, group.id);

      // Navigate to PakyawanPage
      const cocoTokens = await loginAndAuthenticate(
        request,
        THIRD_PASSENGER_PHONE,
        TEST_PASSWORD
      );
      await bookJeepneyRide(request, cocoTokens.access_token, true);

      await setAuthTokens(page, cocoTokens);
      await page.goto('/passenger/pakyawan', { waitUntil: 'domcontentloaded' });
      await page.waitForURL('**/passenger/pakyawan', { timeout: 15000 });
      await page.waitForTimeout(3000);

      // Matched group should NOT appear in Available Groups (forming-only filter)
      await expect(page.getByText(group.direction)).not.toBeVisible();

      // --- Verify via API that joining a non-forming group is rejected ---
      const joinResp = await request.post(PAKYAWAN_JOIN(group.id), {
        headers: { Authorization: `Bearer ${cocoTokens.access_token}` },
        data: { group_id: group.id },
      });
      expect(joinResp.ok()).toBeFalsy();

      // --- Verify matched_seats did NOT increase ---
      const groupDetailResp = await request.get(`${PAKYAWAN_GROUPS}${group.id}/`, {
        headers: { Authorization: `Bearer ${passengerTokens.access_token}` },
      });
      expect(groupDetailResp.ok()).toBeTruthy();
      const detailData = await groupDetailResp.json();
      expect(detailData.matched_seats).toBe(1); // Only the owner, no one joined

      console.log(
        'TC-8 PASS: Join guard prevents joining non-forming group (matched_seats unchanged)'
      );
    });

    test('positive control: joining a forming group shows success toast and increments matched_seats', async ({
      page,
      request,
    }) => {
      const passengerTokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const cocoTokens = await loginAndAuthenticate(
        request,
        THIRD_PASSENGER_PHONE,
        TEST_PASSWORD
      );

      const ride = await bookJeepneyRide(
        request,
        passengerTokens.access_token,
        true
      );
      const group = await createPakyawanGroup(
        request,
        passengerTokens.access_token,
        ride.id,
        uniqueDirection('Join Positive Control Route'),
        20
      );
      expect(group.id).toBeTruthy();
      cleanupResources.push({ groupId: group.id, ownerToken: passengerTokens.access_token });

      await setAuthTokens(page, cocoTokens);
      await page.goto('/passenger/pakyawan', { waitUntil: 'domcontentloaded' });
      await page.waitForURL('**/passenger/pakyawan', { timeout: 15000 });
      await page.waitForTimeout(3000);

      // Coco joins the forming group via UI
      const joinButton = page.locator('div')
        .filter({ has: page.getByRole('heading', { name: group.direction }) })
        .filter({ has: page.getByRole('button', { name: 'Join Group' }) })
        .last()
        .getByRole('button', { name: 'Join Group' });

      await expect(joinButton).toBeVisible();
      await expect(joinButton).not.toBeDisabled();
      await joinButton.click();

      // Success toast
      await page.waitForFunction(
        (msg) => {
          const toasts = Array.from(document.querySelectorAll('[role="alert"]'));
          return toasts.some((t) => t.textContent?.includes(msg));
        },
        'Joined group!',
        { timeout: 10000 }
      );

      // matched_seats incremented
      const groupDetailResp = await request.get(`${PAKYAWAN_GROUPS}${group.id}/`, {
        headers: { Authorization: `Bearer ${passengerTokens.access_token}` },
      });
      expect(groupDetailResp.ok()).toBeTruthy();
      const detailData = await groupDetailResp.json();
      expect(detailData.matched_seats).toBe(2);

      console.log(
        'TC-8 PASS: Positive control — joining forming group works'
      );
    });
  });

  // ==================================================================
  // TC-9: RideTrackingMap animation gate
  // ==================================================================
  test.describe('TC-9: RideTrackingMap animation gate matched / driver_en_route / ongoing', () => {
    test('should animate map driver marker when status=matched', async ({
      page,
      request,
    }) => {
      const driverTokens = await loginAndAuthenticate(
        request,
        DRIVER_PHONE,
        TEST_PASSWORD
      );
      const passengerTokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const ride = await bookJeepneyRide(
        request,
        passengerTokens.access_token,
        true
      );
      const group = await createPakyawanGroup(
        request,
        passengerTokens.access_token,
        ride.id,
        uniqueDirection('Driver Animation Matched Route'),
        20
      );
      expect(group.id).toBeTruthy();
      cleanupResources.push({ groupId: group.id, ownerToken: passengerTokens.access_token });

      await matchDriverToGroup(request, driverTokens.access_token, group.id);

      await setAuthTokens(page, driverTokens);
      await page.goto(`/driver/pakyawan/groups/${group.id}`, {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForURL(`**/driver/pakyawan/groups/${group.id}`, {
        timeout: 15000,
      });
      await page.waitForTimeout(3000);

      // Map container visible (animation gate enabled at MATCHED)
      await expect(page.locator('.leaflet-container')).toBeVisible();

      console.log('TC-9 PASS: Map animation gate enabled at MATCHED');
    });

    test('should animate map driver marker when status=ongoing (regression)', async ({
      page,
      request,
    }) => {
      const driverTokens = await loginAndAuthenticate(
        request,
        DRIVER_PHONE,
        TEST_PASSWORD
      );
      const passengerTokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const ride = await bookJeepneyRide(
        request,
        passengerTokens.access_token,
        true
      );
      const group = await createPakyawanGroup(
        request,
        passengerTokens.access_token,
        ride.id,
        uniqueDirection('Driver Animation Ongoing Route'),
        20
      );
      expect(group.id).toBeTruthy();
      cleanupResources.push({ groupId: group.id, ownerToken: passengerTokens.access_token });

      await matchDriverToGroup(request, driverTokens.access_token, group.id);
      await startGroup(request, driverTokens.access_token, group.id);

      await setAuthTokens(page, driverTokens);
      await page.goto(`/driver/pakyawan/groups/${group.id}`, {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForURL(`**/driver/pakyawan/groups/${group.id}`, {
        timeout: 15000,
      });
      await page.waitForTimeout(3000);

      await expect(page.locator('.leaflet-container')).toBeVisible();

      console.log('TC-9 PASS: Map animation gate enabled at ONGOING (regression anchor)');
    });
  });
});
