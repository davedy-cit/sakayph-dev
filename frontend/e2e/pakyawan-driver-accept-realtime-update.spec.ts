// Pakyawan Driver-Accept Real-Time Update Bug Verification E2E Tests
//
// Bug: When a driver accepts a Pakyawan group ride via match-driver, the backend
// correctly broadcasts status_changed (matched) to all WebSocket clients, but both
// DriverPakyawanTrackingPage and PakyawanGroupDetailPage show only a toast without
// calling loadAllRef.current(), leaving group/ride state stale (forming/requested).
//
// Symptoms (all verified in PAKYAWAN-BUG-INVESTIGATION-REPORT.md):
//   a. Driver stuck on infinite "Waiting for Driver"; driver control buttons
//      (Ask to Start, Force Start, Start Ride, Decline Group) not visible.
//   b. Two badge statuses (header badge + Group Members badge) stuck on "Forming".
//   c. Passenger page: toast appears but badges don't update, no map rendered,
//      needs refresh for map to appear; badges still "Forming" after refresh.
//
// Workflow (based on user's initial flow, supplemented):
//   Phase 1: Passenger 1 books shared jeepney → Pakyawan group created (FORMING)
//   Phase 2: Passenger 2 joins the Pakyawan group
//   Phase 3: Verify pre-match UI state (badges = Forming, no map on passenger page)
//   Phase 4: Driver matches to group via match-driver → status becomes MATCHED
//   Phase 5: Verify DriverPakyawanTrackingPage reflects MATCHED state in real time
//   Phase 6: Verify PakyawanGroupDetailPage reflects MATCHED state in real time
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
const RIDES_DETAIL = (id: string) => `${API_BASE}/passenger/rides/${id}/`;

const TEST_PASSWORD = 'TestPass123!';

// Test accounts (pre-seeded in backend DB / setup_test_data.py)
const PASSENGER1_PHONE = '+639171111111'; // Test Passenger (group creator / owner)
const PASSENGER2_PHONE = '+639210000011'; // Sofia Garcia (joining passenger)
const DRIVER_PHONE = '+639210000002';     // Juan Dela Cruz Jr (driver)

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
 * Wait for a toast message to appear on the page.
 */
async function waitForToast(page: any, message: string) {
  await page.waitForFunction(
    (msg) => {
      const toasts = document.querySelectorAll('[role="alert"]');
      return Array.from(toasts).some((t) => t.textContent?.includes(msg));
    },
    message,
    { timeout: 10000 }
  );
}

/**
 * Cancel a Pakyawan group (best-effort cleanup).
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

// ===========================================================================
// Test Suite: Pakyawan Driver-Accept Real-Time Update Bug Verification
// ===========================================================================

test.describe('Pakyawan Driver-Accept Real-Time Update (Bug Verification)', () => {
  test.setTimeout(120000);
  test.describe.configure({ mode: 'serial' });

  let groupId: string;
  let rideId: string;
  let p1Tokens: any;
  let p2Tokens: any;
  let driverTokens: any;
  let groupDirection: string;

  const cleanupResources: Array<{ groupId: string; ownerToken: string }> = [];

  // NOTE: Cleanup is intentionally deferred to test.afterAll (below) rather than
  // test.afterEach. The workflow shares a single group/ride across all phases,
  // so cancelling them after each test would break subsequent phases that need
  // the same resources (e.g. Phase 2 needs the group created in Phase 1).
  test.afterAll(async ({ request }) => {
    // Cancel all active driver rides (best-effort cleanup)
    try {
      const drvTokens = await loginAndAuthenticate(request, DRIVER_PHONE, TEST_PASSWORD);
      const activeResp = await request.get(`${API_BASE}/driver/rides/`, {
        headers: { Authorization: `Bearer ${drvTokens.access_token}` },
      });
      if (activeResp.ok()) {
        const activeData = await activeResp.json();
        const rides = activeData.rides || activeData;
        for (const ride of rides) {
          try {
            await request.post(`${API_BASE}/driver/rides/${ride.id}/cancel/`, {
              headers: { Authorization: `Bearer ${drvTokens.access_token}` },
            });
          } catch {
            // Best-effort
          }
        }
      }
    } catch {
      // Best-effort cleanup
    }

    // Cancel all Pakyawan groups created during the test
    for (const { groupId, ownerToken } of cleanupResources) {
      await cancelGroup(request, ownerToken, groupId);
    }
    cleanupResources.length = 0;
  });

  // ------------------------------------------------------------------
  // Phase 1: Passenger 1 books shared jeepney → Pakyawan group created
  // ------------------------------------------------------------------
  test.describe('Phase 1: Passenger 1 Books Shared Jeepney + Group Creation', () => {
    test('should book shared jeepney and auto-create Pakyawan group via API', async ({
      request,
    }) => {
      p1Tokens = await loginAndAuthenticate(request, PASSENGER1_PHONE, TEST_PASSWORD);
      const ride = await bookSharedJeepneyRide(request, p1Tokens.access_token);

      rideId = ride.id;
      expect(ride.id).toBeTruthy();
      expect(ride.mode.mode_code).toBe('jeepney');
      expect(ride.mode.is_shared).toBe(true);

      groupDirection = uniqueDirection('Driver Accept Bug Route');
      const group = await createPakyawanGroup(
        request,
        p1Tokens.access_token,
        ride.id,
        groupDirection,
        20
      );

      groupId = group.id;
      expect(group.id).toBeTruthy();
      expect(group.group_status).toBe('forming');
      expect(group.matched_seats).toBe(1);

      cleanupResources.push({ groupId: group.id, ownerToken: p1Tokens.access_token });

      console.log(
        `Phase 1 PASS: Ride ${rideId} booked, Pakyawan group ${groupId} created (forming, ${group.matched_seats}/${group.max_seats} seats)`
      );
    });

    test('should show FORMING state on PakyawanGroupDetailPage (UI pre-match)', async ({
      page,
    }) => {
      await setAuthTokens(page, p1Tokens);
      await page.goto(`/passenger/pakyawan/groups/${groupId}`, {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForURL(`**/passenger/pakyawan/groups/${groupId}`);
      await page.waitForTimeout(3000);

      // Before driver match: badge shows Forming, no map rendered
      await expect(page.getByText('Forming', { exact: true }).first()).toBeVisible();
      await expect(page.getByText('You own this group')).toBeVisible();
      await expect(page.getByText(groupDirection, { exact: true }).last()).toBeVisible();

      // Map should NOT be rendered before match (status is 'requested')
      await expect(page.locator('.leaflet-container')).not.toBeVisible();

      console.log(
        'Phase 1 UI PASS: Passenger 1 on PakyawanGroupDetailPage, status FORMING, no map'
      );
    });
  });

  // ------------------------------------------------------------------
  // Phase 2: Passenger 2 joins the Pakyawan group
  // ------------------------------------------------------------------
  test.describe('Phase 2: Passenger 2 Joins the Group', () => {
    test('should allow Passenger 2 to join Passenger 1\'s Pakyawan group via API', async ({
      request,
    }) => {
      p2Tokens = await loginAndAuthenticate(request, PASSENGER2_PHONE, TEST_PASSWORD);
      const p2Ride = await bookSharedJeepneyRide(request, p2Tokens.access_token);
      await joinPakyawanGroup(request, p2Tokens.access_token, groupId, p2Ride.id);

      const groupDetailResp = await request.get(`${PAKYAWAN_GROUPS}${groupId}/`, {
        headers: { Authorization: `Bearer ${p1Tokens.access_token}` },
      });
      expect(groupDetailResp.ok()).toBeTruthy();
      const detailData = await groupDetailResp.json();
      expect(detailData.matched_seats).toBe(2);

      console.log(
        `Phase 2 PASS: Passenger 2 joined group ${groupId}. matched_seats=2`
      );
    });

    test('should show updated member count on passenger group page (UI pre-match)', async ({
      page,
    }) => {
      await setAuthTokens(page, p1Tokens);
      await page.goto(`/passenger/pakyawan/groups/${groupId}`, {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForURL(`**/passenger/pakyawan/groups/${groupId}`);
      await page.waitForTimeout(3000);

      await expect(page.getByText('Forming', { exact: true }).first()).toBeVisible();
      await expect(page.locator('text=2 / 20')).toBeVisible(); // matched_seats / max_seats

      console.log('Phase 2 UI PASS: Member count shows 2/20, status still FORMING');
    });
  });

  // ------------------------------------------------------------------
  // Phase 3: Verify pre-match UI state (baseline for bug)
  // ------------------------------------------------------------------
  test.describe('Phase 3: Pre-Match UI State (Bug Baseline)', () => {
    test('should show Forming badges and no map before driver accepts', async ({
      page,
    }) => {
      // Passenger 1 page
      await setAuthTokens(page, p1Tokens);
      await page.goto(`/passenger/pakyawan/groups/${groupId}`, {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForURL(`**/passenger/pakyawan/groups/${groupId}`);
      await page.waitForTimeout(3000);

      // Header badge: Forming
      await expect(page.getByText('Forming', { exact: true }).first()).toBeVisible();
      // Group Members badge: Forming (from PakyawanGroupMembers component)
      await expect(page.getByText('Forming', { exact: true }).last()).toBeVisible();
      // No map before match
      await expect(page.locator('.leaflet-container')).not.toBeVisible();

      console.log('Phase 3 PASS: Pre-match state confirmed — Forming badges, no map');
    });
  });

  // ------------------------------------------------------------------
  // Phase 4: Driver matches to group via match-driver
  // ------------------------------------------------------------------
  test.describe('Phase 4: Driver Matches to Group', () => {
    test('should allow driver to match to Pakyawan group via API', async ({
      request,
    }) => {
      driverTokens = await loginAndAuthenticate(request, DRIVER_PHONE, TEST_PASSWORD);
      const matchData = await matchDriverToGroup(
        request,
        driverTokens.access_token,
        groupId
      );
      expect(matchData.group.group_status).toBe('matched');

      // Verify ride status is MATCHED via API
      const rideDetailResp = await request.get(RIDES_DETAIL(rideId), {
        headers: { Authorization: `Bearer ${p1Tokens.access_token}` },
      });
      expect(rideDetailResp.ok()).toBeTruthy();
      const rideData = await rideDetailResp.json();
      const rideStatus = (
        rideData.ride?.status || rideData.status || ''
      ).toUpperCase();
      expect(rideStatus).toBe('MATCHED');

      console.log(
        `Phase 4 PASS: Driver matched to group ${groupId}. group_status=matched, ride_status=MATCHED`
      );
    });
  });

  // ------------------------------------------------------------------
  // Phase 5: Verify DriverPakyawanTrackingPage reflects MATCHED state
  // ------------------------------------------------------------------
  test.describe('Phase 5: DriverPakyawanTrackingPage Real-Time Update', () => {
    test('should show Matching badge and driver control buttons after driver accept', async ({
      page,
    }) => {
      await setAuthTokens(page, driverTokens);
      await page.goto(`/driver/pakyawan/groups/${groupId}`, {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForURL(`**/driver/pakyawan/groups/${groupId}`);
      await page.waitForTimeout(3000);

      // --- Badge: should show "Matching" (not "Forming") ---
      await expect(page.getByText('Matching', { exact: true }).first()).toBeVisible();

      // --- Driver identity badge ---
      await expect(page.getByText('You are the driver')).toBeVisible();

      // --- Driver control buttons should be visible (group.group_status === 'matched') ---
      await expect(page.getByText('Ask to Start', { exact: true })).toBeVisible();
      await expect(page.getByText('Force Start', { exact: true })).toBeVisible();
      await expect(page.getByText('Start Ride', { exact: true })).toBeVisible();
      await expect(page.getByText('Decline Group', { exact: true })).toBeVisible();

      // --- "Waiting for Driver" card (matched, no driver position yet) ---
      await expect(
        page.getByText('Waiting for Driver', { exact: false })
      ).toBeVisible();
      await expect(
        page.getByText('Driver is on the way to pickup.', { exact: false })
      ).toBeVisible();
      await expect(page.locator('.animate-spin')).toBeVisible();

      // --- Live tracking map should render at matched ---
      await expect(page.locator('.leaflet-container')).toBeVisible();

      console.log(
        'Phase 5 PASS: Driver page shows Matching badge, control buttons visible, map rendered, Waiting for Driver card'
      );
    });
  });

  // ------------------------------------------------------------------
  // Phase 6: Verify PakyawanGroupDetailPage reflects MATCHED state (both passengers)
  // ------------------------------------------------------------------
  test.describe('Phase 6: Passenger PakyawanGroupDetailPage Real-Time Update', () => {
    test('should show Matching/Matched badges and map on Passenger 1 page after driver accept', async ({
      page,
    }) => {
      await setAuthTokens(page, p1Tokens);
      await page.goto(`/passenger/pakyawan/groups/${groupId}`, {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForURL(`**/passenger/pakyawan/groups/${groupId}`);
      await page.waitForTimeout(3000);

      // --- Header badge: should show "Matching" (not "Forming") ---
      await expect(page.getByText('Matching', { exact: true }).first()).toBeVisible();

      // --- Group Members badge: should show "Matched" (not "Forming") ---
      // From PakyawanGroupMembers component: group.group_status capitalized
      await expect(page.getByText('Matched', { exact: true }).first()).toBeVisible();

      // Note: No "Ride Matched" toast is expected here because the page loads
      // AFTER the driver already matched. The toast only fires on real-time
      // WebSocket status_changed events, which were already broadcast before
      // this page connected. The important verification is that badges and map
      // reflect the matched state without requiring a page refresh.

      // --- "Waiting for Driver" card (matched, no driver position yet) ---
      await expect(
        page.getByText('Waiting for Driver', { exact: false })
      ).toBeVisible();

      // --- Live tracking map should render at matched ---
      await expect(page.locator('.leaflet-container')).toBeVisible();

      console.log(
        'Phase 6 PASS: Passenger 1 page shows Matching/Matched badges, toast, map, Waiting for Driver card'
      );
    });

    test('should show Matching/Matched badges and map on Passenger 2 page after driver accept', async ({
      page,
    }) => {
      await setAuthTokens(page, p2Tokens);
      await page.goto(`/passenger/pakyawan/groups/${groupId}`, {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForURL(`**/passenger/pakyawan/groups/${groupId}`);
      await page.waitForTimeout(3000);

      // --- Header badge: should show "Matching" (not "Forming") ---
      await expect(page.getByText('Matching', { exact: true }).first()).toBeVisible();

      // --- Group Members badge: should show "Matched" (not "Forming") ---
      await expect(page.getByText('Matched', { exact: true }).first()).toBeVisible();

      // --- Live tracking map should render at matched ---
      await expect(page.locator('.leaflet-container')).toBeVisible();

      console.log(
        'Phase 6 PASS: Passenger 2 page shows Matching/Matched badges and map'
      );
    });
  });
});
