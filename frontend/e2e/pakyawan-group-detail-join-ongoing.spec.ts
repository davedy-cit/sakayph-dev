// Pakyawan Group Detail Page — Join During Forming/Matching + Group Actions Hidden During Ongoing
//
// Tests:
//   1. Passenger can join a Pakyawan group during FORMING status (regression)
//   2. Passenger can join a Pakyawan group during MATCHED status (bug fix)
//   3. Group Actions section is NOT visible when ride status is ONGOING (bug fix)
//   4. Group Actions section IS visible when ride status is FORMING/MATCHED (positive check)
//
// Workflow for test 2 & 3:
//   - Passenger 1 (owner) books shared ride → creates Pakyawan group (FORMING)
//   - Driver matches to group → group_status → MATCHED, ride.status → MATCHED
//   - Passenger 2 joins during MATCHED → matched_seats increments
//   - Driver starts ride → ride.status → ONGOING, group_status → ONGOING
//   - Passenger 1 navigates to detail page → Group Actions section hidden
//
// Testing approach:
//   - All backend API calls via page.request.* (direct to http://localhost:8000)
//   - UI interactions via Playwright browser automation
//   - Auth tokens set in localStorage via page.addInitScript before page load

import { test, expect } from '@playwright/test';

const API_BASE = 'http://localhost:8000/api/v1';
const AUTH_LOGIN = `${API_BASE}/auth/login/`;
const AUTH_OTP_VERIFY = `${API_BASE}/auth/otp/verify/`;
const RIDES_BOOK = `${API_BASE}/passenger/book/`;
const PAKYAWAN_GROUPS = `${API_BASE}/passenger/pakyawan/groups/`;
const PAKYAWAN_JOIN = (groupId: string) => `${PAKYAWAN_GROUPS}${groupId}/join/`;
const PAKYAWAN_MATCH_DRIVER = (groupId: string) => `${PAKYAWAN_GROUPS}${groupId}/match-driver/`;
const PAKYAWAN_START = (groupId: string) => `${PAKYAWAN_GROUPS}${groupId}/start/`;
const PAKYAWAN_LEAVE = (groupId: string) => `${PAKYAWAN_GROUPS}${groupId}/leave/`;
const PAKYAWAN_CANCEL = (groupId: string) => `${PAKYAWAN_GROUPS}${groupId}/cancel/`;
const PAKYAWAN_FARE_SHARES = (groupId: string) => `${PAKYAWAN_GROUPS}${groupId}/fare-shares/`;
const RIDES_DETAIL = (id: string) => `${API_BASE}/passenger/rides/${id}/`;

const TEST_PASSWORD = 'TestPass123!';

// Test accounts
const OWNER_PHONE = '+639210000009';    // Sofia Garcia (group owner / passenger 1)
const JOINER_PHONE = '+639210000011';   // Mark Bautista (joining passenger / passenger 2)
const DRIVER_PHONE = '+639210000002';   // Juan Dela Cruz Jr (matches to group)

function uniqueCoords(baseLat: number, baseLng: number) {
  const offset = (Math.random() * 0.1) - 0.05;
  return { lat: baseLat + offset, lng: baseLng + offset };
}

function uniqueDirection(base = 'Quezon City -> Manila') {
  return `${base} #${Math.floor(Math.random() * 100000)}`;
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
  maxSeats = 4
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
 * Driver matches to a Pakyawan group (FORMING → MATCHED).
 */
async function driverMatchToGroup(
  request: any,
  token: string,
  groupId: string
) {
  const resp = await request.post(PAKYAWAN_MATCH_DRIVER(groupId), {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(resp.ok(), `Driver match failed: ${await resp.text()}`).toBeTruthy();
  return resp.json();
}

/**
 * Driver starts the Pakyawan group ride (MATCHED → ONGOING).
 */
async function driverStartGroup(
  request: any,
  token: string,
  groupId: string
) {
  const resp = await request.post(PAKYAWAN_START(groupId), {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(resp.ok(), `Driver start failed: ${await resp.text()}`).toBeTruthy();
  return resp.json();
}

/**
 * Join a Pakyawan group as a passenger.
 */
async function joinPakyawanGroup(
  request: any,
  token: string,
  groupId: string,
  rideId?: string
) {
  const resp = await request.post(PAKYAWAN_JOIN(groupId), {
    headers: { Authorization: `Bearer ${token}` },
    data: { group_id: groupId, ...(rideId ? { ride_id: rideId } : {}) },
  });
  return resp;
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

// ---------------------------------------------------------------
// Test Suite: Pakyawan Group Join During Forming/Matching + Group Actions Hidden During Ongoing
// ---------------------------------------------------------------

test.describe('Pakyawan Group Detail — Join During Forming/Matching + Group Actions Hidden During Ongoing', () => {
  test.setTimeout(120000);
  test.describe.configure({ mode: 'serial' });

  // ------------------------------------------------------------------
  // Cleanup: cancel all Pakyawan groups created during testing
  // ------------------------------------------------------------------
  const cleanupResources: Array<{ groupId: string; ownerToken: string }> = [];

  test.afterEach(async ({ request }) => {
    for (const { groupId, ownerToken } of cleanupResources) {
      try {
        await request.post(PAKYAWAN_CANCEL(groupId), {
          headers: { Authorization: `Bearer ${ownerToken}` },
        });
      } catch {
        // Best-effort cleanup; ignore errors
      }
    }
    cleanupResources.length = 0;
  });

  // ------------------------------------------------------------------
  // Test 1: Join during FORMING status (regression)
  // ------------------------------------------------------------------
  test.describe('Join During Forming Status', () => {
    test('should allow a passenger to join a Pakyawan group during FORMING status', async ({
      page,
      request,
    }) => {
      // --- Setup: Owner creates shared ride + Pakyawan group (FORMING) ---
      const ownerTokens = await loginAndAuthenticate(request, OWNER_PHONE, TEST_PASSWORD);
      const ownerRide = await bookSharedJeepneyRide(request, ownerTokens.access_token);
      const ownerDirection = uniqueDirection('Owner Forming Group');
      const ownerGroup = await createPakyawanGroup(
        request,
        ownerTokens.access_token,
        ownerRide.id,
        ownerDirection,
        4
      );
      expect(ownerGroup.group_status).toBe('forming');
      expect(ownerGroup.matched_seats).toBe(1);
      cleanupResources.push({ groupId: ownerGroup.id, ownerToken: ownerTokens.access_token });

      // --- Joiner joins the group during FORMING ---
      const joinerTokens = await loginAndAuthenticate(request, JOINER_PHONE, TEST_PASSWORD);
      const joinResp = await joinPakyawanGroup(
        request,
        joinerTokens.access_token,
        ownerGroup.id,
        ownerRide.id
      );
      expect(joinResp.ok(), `Join during forming failed: ${await joinResp.text()}`).toBeTruthy();

      // Verify matched_seats incremented
      const groupResp = await request.get(`${PAKYAWAN_GROUPS}${ownerGroup.id}/`, {
        headers: { Authorization: `Bearer ${ownerTokens.access_token}` },
      });
      expect(groupResp.ok()).toBeTruthy();
      const groupData = await groupResp.json();
      expect(groupData.matched_seats).toBe(2); // Owner + Joiner

      console.log(
        `FORMING JOIN PASS: Joiner joined group ${ownerGroup.id} during FORMING. ` +
        `matched_seats: 1 → ${groupData.matched_seats}`
      );
    });
  });

  // ------------------------------------------------------------------
  // Test 2: Join during MATCHED status (bug fix)
  // ------------------------------------------------------------------
  test.describe('Join During Matched Status', () => {
    test('should allow a passenger to join a Pakyawan group during MATCHED status', async ({
      page,
      request,
    }) => {
      // --- Setup: Owner creates shared ride + Pakyawan group (FORMING) ---
      const ownerTokens = await loginAndAuthenticate(request, OWNER_PHONE, TEST_PASSWORD);
      const ownerRide = await bookSharedJeepneyRide(request, ownerTokens.access_token);
      const ownerDirection = uniqueDirection('Owner Matched Group');
      const ownerGroup = await createPakyawanGroup(
        request,
        ownerTokens.access_token,
        ownerRide.id,
        ownerDirection,
        4
      );
      expect(ownerGroup.group_status).toBe('forming');
      cleanupResources.push({ groupId: ownerGroup.id, ownerToken: ownerTokens.access_token });

      // --- Driver matches to the group (FORMING → MATCHED) ---
      const driverTokens = await loginAndAuthenticate(request, DRIVER_PHONE, TEST_PASSWORD);
      await driverMatchToGroup(request, driverTokens.access_token, ownerGroup.id);

      // Verify group is now MATCHED
      const groupAfterMatch = await request.get(`${PAKYAWAN_GROUPS}${ownerGroup.id}/`, {
        headers: { Authorization: `Bearer ${ownerTokens.access_token}` },
      });
      expect(groupAfterMatch.ok()).toBeTruthy();
      const matchData = await groupAfterMatch.json();
      expect(matchData.group_status).toBe('matched');

      // --- Joiner joins the group during MATCHED (the bug fix scenario) ---
      const joinerTokens = await loginAndAuthenticate(request, JOINER_PHONE, TEST_PASSWORD);
      const joinResp = await joinPakyawanGroup(
        request,
        joinerTokens.access_token,
        ownerGroup.id,
        ownerRide.id
      );
      expect(joinResp.ok(), `Join during matched failed: ${await joinResp.text()}`).toBeTruthy();
      const joinData = await joinResp.json();
      expect(joinData.message).toContain('Joined');

      // Verify matched_seats incremented
      const groupAfterJoin = await request.get(`${PAKYAWAN_GROUPS}${ownerGroup.id}/`, {
        headers: { Authorization: `Bearer ${ownerTokens.access_token}` },
      });
      expect(groupAfterJoin.ok()).toBeTruthy();
      const joinGroupData = await groupAfterJoin.json();
      expect(joinGroupData.matched_seats).toBe(2); // Owner + Joiner

      // Verify joiner is in fare shares
      const fareSharesResp = await request.get(PAKYAWAN_FARE_SHARES(ownerGroup.id), {
        headers: { Authorization: `Bearer ${joinerTokens.access_token}` },
      });
      expect(fareSharesResp.ok()).toBeTruthy();
      const fareShares = await fareSharesResp.json();
      const joinerFareShare = fareShares.some(
        (f: any) => f.passenger_name === 'Mark Bautista' || f.passenger === JOINER_PHONE
      );
      expect(joinerFareShare).toBeTruthy();

      console.log(
        `MATCHED JOIN PASS: Joiner joined group ${ownerGroup.id} during MATCHED. ` +
        `matched_seats: 1 → ${joinGroupData.matched_seats}`
      );
    });
  });

  // ------------------------------------------------------------------
  // Test 3: Group Actions hidden during ONGOING status (bug fix)
  // ------------------------------------------------------------------
  test.describe('Group Actions Hidden During Ongoing Status', () => {
    test('should NOT show Group Actions section when ride status is ONGOING', async ({
      page,
      request,
    }) => {
      // --- Setup: Owner creates shared ride + Pakyawan group (FORMING) ---
      const ownerTokens = await loginAndAuthenticate(request, OWNER_PHONE, TEST_PASSWORD);
      const ownerRide = await bookSharedJeepneyRide(request, ownerTokens.access_token);
      const ownerDirection = uniqueDirection('Owner Ongoing Group');
      const ownerGroup = await createPakyawanGroup(
        request,
        ownerTokens.access_token,
        ownerRide.id,
        ownerDirection,
        4
      );
      cleanupResources.push({ groupId: ownerGroup.id, ownerToken: ownerTokens.access_token });

      // --- Driver matches to the group (FORMING → MATCHED) ---
      const driverTokens = await loginAndAuthenticate(request, DRIVER_PHONE, TEST_PASSWORD);
      await driverMatchToGroup(request, driverTokens.access_token, ownerGroup.id);

      // --- Driver starts the ride (MATCHED → ONGOING) ---
      await driverStartGroup(request, driverTokens.access_token, ownerGroup.id);

      // Verify ride is ONGOING
      const rideResp = await request.get(RIDES_DETAIL(ownerRide.id), {
        headers: { Authorization: `Bearer ${ownerTokens.access_token}` },
      });
      expect(rideResp.ok()).toBeTruthy();
      const rideData = await rideResp.json();
      const rideStatus = (rideData.ride?.status || rideData.status || '').toLowerCase();
      expect(rideStatus).toBe('ongoing');

      // --- Owner navigates to detail page ---
      await setAuthTokens(page, ownerTokens);
      await page.goto(`/passenger/pakyawan/groups/${ownerGroup.id}`, {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForURL(`**/passenger/pakyawan/groups/${ownerGroup.id}`, {
        timeout: 15000,
      });

      // Verify we're on the detail page
      await expect(page.url()).toContain(`/passenger/pakyawan/groups/${ownerGroup.id}`);
      await expect(page.locator('h1')).toContainText('Pakyawan Group');

      // --- Group Actions section should NOT be visible ---
      const groupActionsCard = page.locator('text=Group Actions');
      await expect(groupActionsCard).not.toBeVisible();

      // --- Leave Group button should NOT be visible ---
      const leaveButton = page.getByRole('button', { name: /leave group/i });
      await expect(leaveButton).not.toBeVisible();

      // --- Cancel Group button should NOT be visible ---
      const cancelButton = page.getByRole('button', { name: /cancel group/i });
      await expect(cancelButton).not.toBeVisible();

      console.log(
        `ONGOING GROUP ACTIONS HIDDEN PASS: Group Actions section is NOT visible ` +
        `when ride status is ONGOING for group ${ownerGroup.id}`
      );
    });
  });

  // ------------------------------------------------------------------
  // Test 4: Group Actions visible during FORMING/MATCHED (positive check)
  // ------------------------------------------------------------------
  test.describe('Group Actions Visible During Forming/Matched', () => {
    test('should show Group Actions section when ride status is FORMING', async ({
      page,
      request,
    }) => {
      const ownerTokens = await loginAndAuthenticate(request, OWNER_PHONE, TEST_PASSWORD);
      const ownerRide = await bookSharedJeepneyRide(request, ownerTokens.access_token);
      const ownerDirection = uniqueDirection('Owner Forming Actions Group');
      const ownerGroup = await createPakyawanGroup(
        request,
        ownerTokens.access_token,
        ownerRide.id,
        ownerDirection,
        4
      );
      cleanupResources.push({ groupId: ownerGroup.id, ownerToken: ownerTokens.access_token });

      await setAuthTokens(page, ownerTokens);
      await page.goto(`/passenger/pakyawan/groups/${ownerGroup.id}`, {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForURL(`**/passenger/pakyawan/groups/${ownerGroup.id}`, {
        timeout: 15000,
      });

      // Group Actions section should be visible
      await expect(page.getByText('Group Actions')).toBeVisible();

      // Leave Group button should be visible (owner with no others joined)
      await expect(page.getByRole('button', { name: /leave group/i })).toBeVisible();

      console.log(
        `FORMING GROUP ACTIONS VISIBLE PASS: Group Actions section IS visible ` +
        `when ride status is FORMING for group ${ownerGroup.id}`
      );
    });

    test('should show Group Actions section when ride status is MATCHED', async ({
      page,
      request,
    }) => {
      const ownerTokens = await loginAndAuthenticate(request, OWNER_PHONE, TEST_PASSWORD);
      const ownerRide = await bookSharedJeepneyRide(request, ownerTokens.access_token);
      const ownerDirection = uniqueDirection('Owner Matched Actions Group');
      const ownerGroup = await createPakyawanGroup(
        request,
        ownerTokens.access_token,
        ownerRide.id,
        ownerDirection,
        4
      );
      cleanupResources.push({ groupId: ownerGroup.id, ownerToken: ownerTokens.access_token });

      // Driver matches to the group (FORMING → MATCHED)
      const driverTokens = await loginAndAuthenticate(request, DRIVER_PHONE, TEST_PASSWORD);
      await driverMatchToGroup(request, driverTokens.access_token, ownerGroup.id);

      await setAuthTokens(page, ownerTokens);
      await page.goto(`/passenger/pakyawan/groups/${ownerGroup.id}`, {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForURL(`**/passenger/pakyawan/groups/${ownerGroup.id}`, {
        timeout: 15000,
      });

      // Group Actions section should still be visible during MATCHED
      await expect(page.getByText('Group Actions')).toBeVisible();

      console.log(
        `MATCHED GROUP ACTIONS VISIBLE PASS: Group Actions section IS visible ` +
        `when ride status is MATCHED for group ${ownerGroup.id}`
      );
    });
  });

  // ------------------------------------------------------------------
  // Test 5: Group remains in listing during MATCHED, removed during ONGOING
  // ------------------------------------------------------------------
  test.describe('Group Listing Visibility During Forming/Matched/Ongoing', () => {
    test('should remain in Available Groups during MATCHED, removed during ONGOING', async ({
      page,
      request,
    }) => {
      // --- Setup: Owner creates shared ride + Pakyawan group (FORMING) ---
      const ownerTokens = await loginAndAuthenticate(request, OWNER_PHONE, TEST_PASSWORD);
      const ownerRide = await bookSharedJeepneyRide(request, ownerTokens.access_token);
      const ownerDirection = uniqueDirection('Listing Visibility Group');
      const ownerGroup = await createPakyawanGroup(
        request,
        ownerTokens.access_token,
        ownerRide.id,
        ownerDirection,
        4
      );
      cleanupResources.push({ groupId: ownerGroup.id, ownerToken: ownerTokens.access_token });

      // --- A third passenger (not owner, not member) checks the listing ---
      const viewerTokens = await loginAndAuthenticate(request, JOINER_PHONE, TEST_PASSWORD);

      // Helper to check if group appears in the Available Groups listing
      const checkGroupInListing = async (): Promise<boolean> => {
        const groupsResp = await request.get(PAKYAWAN_GROUPS, {
          headers: { Authorization: `Bearer ${viewerTokens.access_token}` },
        });
        expect(groupsResp.ok(), 'Failed to fetch groups listing').toBeTruthy();
        const groups = await groupsResp.json();
        return groups.some((g: any) => g.id === ownerGroup.id);
      };

      // --- Phase 1: Group in FORMING should be in listing ---
      let inListing = await checkGroupInListing();
      expect(inListing).toBeTruthy();
      console.log('LISTING PASS: Group visible during FORMING');

      // --- Phase 2: Driver matches (FORMING → MATCHED), group should still be in listing ---
      const driverTokens = await loginAndAuthenticate(request, DRIVER_PHONE, TEST_PASSWORD);
      await driverMatchToGroup(request, driverTokens.access_token, ownerGroup.id);

      // Verify group status is MATCHED via API
      const groupAfterMatch = await request.get(`${PAKYAWAN_GROUPS}${ownerGroup.id}/`, {
        headers: { Authorization: `Bearer ${ownerTokens.access_token}` },
      });
      expect(groupAfterMatch.ok()).toBeTruthy();
      const matchData = await groupAfterMatch.json();
      expect(matchData.group_status).toBe('matched');

      // Group should still be in listing for the viewer
      inListing = await checkGroupInListing();
      expect(inListing).toBeTruthy();
      console.log('LISTING PASS: Group still visible during MATCHED');

      // --- Phase 3: Driver starts ride (MATCHED → ONGOING), group should be removed ---
      await driverStartGroup(request, driverTokens.access_token, ownerGroup.id);

      // Verify via API that the backend excludes ONGOING groups from listing
      const groupsAfterStart = await request.get(PAKYAWAN_GROUPS, {
        headers: { Authorization: `Bearer ${viewerTokens.access_token}` },
      });
      expect(groupsAfterStart.ok()).toBeTruthy();
      const groupsList = await groupsAfterStart.json();
      const groupStillInListing = groupsList.some((g: any) => g.id === ownerGroup.id);
      expect(groupStillInListing).toBeFalsy();
      console.log('LISTING PASS: Group removed from listing during ONGOING');
    });
  });
});
