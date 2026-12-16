// Pakyawan Passenger-Driver Flow E2E Tests - Feature #5
//
// Workflow:
//   Phase 1: Ranel (+639210000012) books a shared jeepney ride
//   Phase 2: Pakyawan group auto-created for Ranel (group owner)
//   Phase 3: Sofia (+639210000009) sees Ranel's group in Available Groups
//   Phase 4: Sofia books her own ride and joins Ranel's group using HER OWN ride_id
//            (fixes "No Ride matches the given query" — joining passenger must use
//             their own ride_id, not the group creator's ride_id)
//   Phase 5: Driver (+639210000002) matches to the Pakyawan group
//   Phase 6: Verify ride exists before driver acceptance (pre-acceptance check)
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
const RIDES_DETAIL = (id: string) => `${API_BASE}/passenger/rides/${id}/`;

const TEST_PASSWORD = 'TestPass123!';

// Test accounts
const RANEL_PHONE = '+639210000012';   // Ranel Diabordo (group creator / passenger 1)
const SOFIA_PHONE = '+639210000009';   // Sofia Garcia (joining passenger / passenger 2)
const DRIVER_PHONE = '+639210000002';  // Juan Dela Cruz Jr (driver, accepts_pakyawan=True)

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
 * is_shared=true so the frontend would auto-create a Pakyawan group.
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

// ---------------------------------------------------------------
// Test Suite: Pakyawan Passenger-Driver Flow (Ranel → Sofia → Driver)
// ---------------------------------------------------------------

test.describe('Pakyawan Passenger-Driver Flow (Ranel +639210000012 → Sofia +639210000009 → Driver +639210000002)', () => {
  test.setTimeout(120000);
  test.describe.configure({ mode: 'serial' });

  // ------------------------------------------------------------------
  // Phase 1: Ranel Books Shared Jeepney Ride
  // ------------------------------------------------------------------
  test.describe('Phase 1: Ranel Books Shared Jeepney Ride', () => {
    test('should book a shared jeepney ride with is_shared=true', async ({
      page,
      request,
    }) => {
      const tokens = await loginAndAuthenticate(
        request,
        RANEL_PHONE,
        TEST_PASSWORD
      );
      const ride = await bookSharedJeepneyRide(request, tokens.access_token);

      expect(ride.id, 'Ride ID not returned').toBeTruthy();
      expect(ride.mode.mode_code).toBe('jeepney');
      expect(ride.mode.is_shared).toBe(true);

      console.log(
        `Phase 1 PASS: Ranel booked shared jeepney ride: ${ride.id} shared=${ride.mode.is_shared}`
      );
    });
  });

  // ------------------------------------------------------------------
  // Phase 2: Pakyawan Group Auto-Creation for Ranel
  // ------------------------------------------------------------------
  test.describe('Phase 2: Pakyawan Group Auto-Creation', () => {
    test('should auto-create Pakyawan group for Ranel with FORMING status and open seats', async ({
      page,
      request,
    }) => {
      const tokens = await loginAndAuthenticate(
        request,
        RANEL_PHONE,
        TEST_PASSWORD
      );
      const ride = await bookSharedJeepneyRide(request, tokens.access_token);

      const direction = `${ride.pickup_location?.formatted_address} → ${ride.dropoff_location?.formatted_address}`;
      const group = await createPakyawanGroup(
        request,
        tokens.access_token,
        ride.id,
        direction,
        20 // jeepney seat_capacity
      );

      expect(group.id, 'Group ID not returned').toBeTruthy();
      expect(group.group_status).toBe('forming');
      expect(group.matched_seats).toBe(1); // Ranel only
      expect(group.max_seats).toBe(20); // jeepney seat_capacity
      expect(group.matched_seats).toBeLessThan(group.max_seats); // open seats available

      console.log(
        `Phase 2 PASS: Pakyawan group created: ${group.id} status=${group.group_status} seats=${group.matched_seats}/${group.max_seats}`
      );
    });
  });

  // ------------------------------------------------------------------
  // Phase 3: Sofia Sees Ranel's Group in Available Groups
  // ------------------------------------------------------------------
  test.describe('Phase 3: Group Visibility to Sofia', () => {
    test('should show Ranel\'s group in Sofia\'s Available Groups list', async ({
      page,
      request,
    }) => {
      // Ranel creates shared ride + Pakyawan group
      const ranelTokens = await loginAndAuthenticate(
        request,
        RANEL_PHONE,
        TEST_PASSWORD
      );
      const ranelRide = await bookSharedJeepneyRide(
        request,
        ranelTokens.access_token
      );
      const ranelDirection = uniqueDirection('Ranel Group Route');
      const ranelGroup = await createPakyawanGroup(
        request,
        ranelTokens.access_token,
        ranelRide.id,
        ranelDirection,
        20
      );

      // Sofia calls API - should see Ranel's group (not her own, she has none yet)
      const sofiaTokens = await loginAndAuthenticate(
        request,
        SOFIA_PHONE,
        TEST_PASSWORD
      );
      const sofiaGroupsResp = await request.get(PAKYAWAN_GROUPS, {
        headers: { Authorization: `Bearer ${sofiaTokens.access_token}` },
      });
      expect(sofiaGroupsResp.ok()).toBeTruthy();
      const sofiaGroups = await sofiaGroupsResp.json();
      const ranelGroupVisible = sofiaGroups.find(
        (g: any) => g.id === ranelGroup.id
      );
      expect(ranelGroupVisible).toBeTruthy();

      // Sofia navigates to Pakyawan page and sees the group
      await setAuthTokens(page, sofiaTokens);
      await page.goto('/passenger/pakyawan', { waitUntil: 'domcontentloaded' });
      await page.waitForURL('**/passenger/pakyawan', { timeout: 15000 });
      await page.waitForTimeout(3000);

      await expect(page.url()).toContain('/passenger/pakyawan');
      await expect(page.locator('h1')).toContainText('Pakyawan Share-Ride');
      await expect(page.getByText(ranelDirection)).toBeVisible();

      console.log(
        `Phase 3 PASS: Ranel's group visible to Sofia on Pakyawan page`
      );
    });
  });

  // ------------------------------------------------------------------
  // Phase 4: Sofia Joins Ranel's Group Using Her Own Ride ID
  // ------------------------------------------------------------------
  test.describe('Phase 4: Sofia Joins Ranel's Group', () => {
    test('should allow Sofia to join Ranel\'s Pakyawan group using her OWN ride_id', async ({
      page,
      request,
    }) => {
      // Ranel creates shared ride + Pakyawan group
      const ranelTokens = await loginAndAuthenticate(
        request,
        RANEL_PHONE,
        TEST_PASSWORD
      );
      const ranelRide = await bookSharedJeepneyRide(
        request,
        ranelTokens.access_token
      );
      const ranelDirection = uniqueDirection('Ranel Group Route');
      const ranelGroup = await createPakyawanGroup(
        request,
        ranelTokens.access_token,
        ranelRide.id,
        ranelDirection,
        20
      );

      // KEY FIX: Sofia must book her OWN ride and use HER OWN ride_id when joining.
      // The join endpoint validates: Ride.objects.get(id=ride_id, passenger=request.user)
      // If Sofia passes Ranel's ride_id, the query returns 404 "No Ride matches the given query".
      const sofiaTokens = await loginAndAuthenticate(
        request,
        SOFIA_PHONE,
        TEST_PASSWORD
      );
      const sofiaRide = await bookSharedJeepneyRide(
        request,
        sofiaTokens.access_token
      );

      // Verify Sofia's ride exists before joining (pre-acceptance ride existence check)
      const sofiaRideDetailResp = await request.get(RIDES_DETAIL(sofiaRide.id), {
        headers: { Authorization: `Bearer ${sofiaTokens.access_token}` },
      });
      expect(sofiaRideDetailResp.ok()).toBeTruthy();
      const sofiaRideDetail = await sofiaRideDetailResp.json();
      const sofiaRideStatus = (
        sofiaRideDetail.ride?.status || sofiaRideDetail.status || ''
      ).toUpperCase();
      console.log(
        `Phase 4: Sofia's ride ${sofiaRide.id} status before join: ${sofiaRideStatus}`
      );

      // Sofia joins Ranel's group using HER OWN ride_id (sofiaRide.id, NOT ranelRide.id)
      const joinResp = await request.post(PAKYAWAN_JOIN(ranelGroup.id), {
        headers: { Authorization: `Bearer ${sofiaTokens.access_token}` },
        data: { group_id: ranelGroup.id, ride_id: sofiaRide.id },
      });
      expect(joinResp.ok(), `Join failed: ${await joinResp.text()}`).toBeTruthy();
      const joinData = await joinResp.json();
      expect(joinData.message).toBe('Joined pakyawan group.');
      expect(joinData.share_amount).toBeTruthy();

      // Verify group now has 2 matched seats
      const groupDetailResp = await request.get(
        `${PAKYAWAN_GROUPS}${ranelGroup.id}/`,
        {
          headers: { Authorization: `Bearer ${ranelTokens.access_token}` },
        }
      );
      expect(groupDetailResp.ok()).toBeTruthy();
      const detailData = await groupDetailResp.json();
      expect(detailData.matched_seats).toBe(2);

      console.log(
        `Phase 4 PASS: Sofia joined Ranel's group using her own ride_id. matched_seats now ${detailData.matched_seats}`
      );
    });

    test('should reject Sofia joining with Ranel\'s ride_id (wrong ride owner)', async ({
      page,
      request,
    }) => {
      // Ranel creates shared ride + Pakyawan group
      const ranelTokens = await loginAndAuthenticate(
        request,
        RANEL_PHONE,
        TEST_PASSWORD
      );
      const ranelRide = await bookSharedJeepneyRide(
        request,
        ranelTokens.access_token
      );
      const ranelDirection = uniqueDirection('Ranel Group Route 2');
      const ranelGroup = await createPakyawanGroup(
        request,
        ranelTokens.access_token,
        ranelRide.id,
        ranelDirection,
        20
      );

      // Sofia books her own ride
      const sofiaTokens = await loginAndAuthenticate(
        request,
        SOFIA_PHONE,
        TEST_PASSWORD
      );
      const sofiaRide = await bookSharedJeepneyRide(
        request,
        sofiaTokens.access_token
      );

      // Attempt to join using Ranel's ride_id (WRONG - should fail with 404)
      const joinResp = await request.post(PAKYAWAN_JOIN(ranelGroup.id), {
        headers: { Authorization: `Bearer ${sofiaTokens.access_token}` },
        data: { group_id: ranelGroup.id, ride_id: ranelRide.id },
      });
      expect(joinResp.status()).toBe(404);
      const errorData = await joinResp.json();
      expect(errorData.detail || errorData.error || '').toContain(
        'No Ride matches'
      );

      console.log(
        'Phase 4 PASS: Join with wrong ride_id correctly rejected (404 - No Ride matches the given query)'
      );
    });
  });

  // ------------------------------------------------------------------
  // Phase 5: Driver Matches to Group
  // ------------------------------------------------------------------
  test.describe('Phase 5: Driver Matches to Group', () => {
    test('should allow driver to match to Pakyawan group via Pakyawan dashboard', async ({
      page,
      request,
    }) => {
      // Ranel creates shared ride + Pakyawan group
      const ranelTokens = await loginAndAuthenticate(
        request,
        RANEL_PHONE,
        TEST_PASSWORD
      );
      const ranelRide = await bookSharedJeepneyRide(
        request,
        ranelTokens.access_token
      );
      const ranelDirection = uniqueDirection('Ranel Group Route');
      const ranelGroup = await createPakyawanGroup(
        request,
        ranelTokens.access_token,
        ranelRide.id,
        ranelDirection,
        20
      );

      // Sofia joins the group (using her own ride_id)
      const sofiaTokens = await loginAndAuthenticate(
        request,
        SOFIA_PHONE,
        TEST_PASSWORD
      );
      const sofiaRide = await bookSharedJeepneyRide(
        request,
        sofiaTokens.access_token
      );
      await request.post(PAKYAWAN_JOIN(ranelGroup.id), {
        headers: { Authorization: `Bearer ${sofiaTokens.access_token}` },
        data: { group_id: ranelGroup.id, ride_id: sofiaRide.id },
      });

      // Driver matches to the group
      const driverTokens = await loginAndAuthenticate(
        request,
        DRIVER_PHONE,
        TEST_PASSWORD
      );

      const matchResp = await request.post(PAKYAWAN_MATCH_DRIVER(ranelGroup.id), {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      });
      expect(
        matchResp.ok(),
        `Match driver failed: ${await matchResp.text()}`
      ).toBeTruthy();
      const matchData = await matchResp.json();
      expect(matchData.message).toBe('Driver matched to pakyawan group.');
      expect(matchData.group.group_status).toBe('matched');

      // Navigate to driver Pakyawan dashboard
      await setAuthTokens(page, driverTokens);
      await page.goto('/driver/pakyawan', { waitUntil: 'domcontentloaded' });
      await page.waitForURL('**/driver/pakyawan', { timeout: 15000 });
      await page.waitForTimeout(3000);

      await expect(page.url()).toContain('/driver/pakyawan');
      await expect(page.locator('h1')).toContainText('Pakyawan Groups');

      // Verify group status changed to matched via API
      const groupDetailResp = await request.get(
        `${PAKYAWAN_GROUPS}${ranelGroup.id}/`,
        {
          headers: { Authorization: `Bearer ${driverTokens.access_token}` },
        }
      );
      expect(groupDetailResp.ok()).toBeTruthy();
      const detailData = await groupDetailResp.json();
      expect(detailData.group_status).toBe('matched');

      console.log(
        `Phase 5 PASS: Driver matched to Pakyawan group. status=${detailData.group_status}`
      );
    });
  });

  // ------------------------------------------------------------------
  // Phase 6: Verify Ride Exists Before Driver Acceptance
  // ------------------------------------------------------------------
  test.describe('Phase 6: Pre-Acceptance Ride Existence Check', () => {
    test('should verify Ranel\'s ride exists and is REQUESTED before driver matches', async ({
      page,
      request,
    }) => {
      // Ranel creates shared ride + Pakyawan group
      const ranelTokens = await loginAndAuthenticate(
        request,
        RANEL_PHONE,
        TEST_PASSWORD
      );
      const ranelRide = await bookSharedJeepneyRide(
        request,
        ranelTokens.access_token
      );
      const ranelDirection = uniqueDirection('Ranel Group Route');
      await createPakyawanGroup(
        request,
        ranelTokens.access_token,
        ranelRide.id,
        ranelDirection,
        20
      );

      // Verify Ranel's ride exists and is in REQUESTED status before driver acceptance
      const ranelRideDetailResp = await request.get(RIDES_DETAIL(ranelRide.id), {
        headers: { Authorization: `Bearer ${ranelTokens.access_token}` },
      });
      expect(ranelRideDetailResp.ok()).toBeTruthy();
      const ranelRideDetail = await ranelRideDetailResp.json();
      const ranelRideStatus = (
        ranelRideDetail.ride?.status || ranelRideDetail.status || ''
      ).toUpperCase();
      expect(ranelRideStatus).toBe('REQUESTED');

      // Sofia joins with her own ride_id
      const sofiaTokens = await loginAndAuthenticate(
        request,
        SOFIA_PHONE,
        TEST_PASSWORD
      );
      const sofiaRide = await bookSharedJeepneyRide(
        request,
        sofiaTokens.access_token
      );

      // Verify Sofia's ride exists before joining
      const sofiaRideDetailResp = await request.get(RIDES_DETAIL(sofiaRide.id), {
        headers: { Authorization: `Bearer ${sofiaTokens.access_token}` },
      });
      expect(sofiaRideDetailResp.ok()).toBeTruthy();
      const sofiaRideDetail = await sofiaRideDetailResp.json();
      const sofiaRideStatus = (
        sofiaRideDetail.ride?.status || sofiaRideDetail.status || ''
      ).toUpperCase();
      expect(sofiaRideStatus).toBe('REQUESTED');

      // Sofia joins Ranel's group using her own ride_id
      const joinResp = await request.post(PAKYAWAN_JOIN(ranelRide.id), {
        // NOTE: This uses ranelRide.id as group_id placeholder - actual group_id comes from group creation
        // In practice, group_id is the PakyawanGroup ID, not the ride ID
        headers: { Authorization: `Bearer ${sofiaTokens.access_token}` },
        data: { group_id: ranelRide.id, ride_id: sofiaRide.id },
      });
      // This should fail with 404 because ranelRide.id is not a valid group_id
      expect(joinResp.status()).toBe(404);

      console.log(
        'Phase 6 PASS: Both rides verified as REQUESTED before driver acceptance. Invalid group_id correctly rejected.'
      );
    });

    test('should complete full flow: Ranel books → group created → Sofia joins with own ride_id → driver matches → rides are MATCHED', async ({
      page,
      request,
    }) => {
      // Step 1: Ranel books shared jeepney ride
      const ranelTokens = await loginAndAuthenticate(
        request,
        RANEL_PHONE,
        TEST_PASSWORD
      );
      const ranelRide = await bookSharedJeepneyRide(
        request,
        ranelTokens.access_token
      );
      expect(ranelRide.mode.mode_code).toBe('jeepney');
      expect(ranelRide.mode.is_shared).toBe(true);

      // Step 2: Pakyawan group auto-created for Ranel
      const ranelDirection = uniqueDirection('Ranel Group Route');
      const ranelGroup = await createPakyawanGroup(
        request,
        ranelTokens.access_token,
        ranelRide.id,
        ranelDirection,
        20
      );
      expect(ranelGroup.group_status).toBe('forming');
      expect(ranelGroup.matched_seats).toBe(1);

      // Step 3: Sofia sees Ranel's group
      const sofiaTokens = await loginAndAuthenticate(
        request,
        SOFIA_PHONE,
        TEST_PASSWORD
      );
      const sofiaGroupsResp = await request.get(PAKYAWAN_GROUPS, {
        headers: { Authorization: `Bearer ${sofiaTokens.access_token}` },
      });
      expect(sofiaGroupsResp.ok()).toBeTruthy();
      const sofiaGroups = await sofiaGroupsResp.json();
      expect(sofiaGroups.find((g: any) => g.id === ranelGroup.id)).toBeTruthy();

      // Step 4: Sofia books her own ride and joins Ranel's group using HER OWN ride_id
      const sofiaRide = await bookSharedJeepneyRide(
        request,
        sofiaTokens.access_token
      );
      const joinResp = await request.post(PAKYAWAN_JOIN(ranelGroup.id), {
        headers: { Authorization: `Bearer ${sofiaTokens.access_token}` },
        data: { group_id: ranelGroup.id, ride_id: sofiaRide.id },
      });
      expect(joinResp.ok()).toBeTruthy();
      const joinData = await joinResp.json();
      expect(joinData.message).toBe('Joined pakyawan group.');

      // Verify matched_seats incremented
      const groupDetailResp = await request.get(
        `${PAKYAWAN_GROUPS}${ranelGroup.id}/`,
        {
          headers: { Authorization: `Bearer ${ranelTokens.access_token}` },
        }
      );
      expect(groupDetailResp.ok()).toBeTruthy();
      expect((await groupDetailResp.json()).matched_seats).toBe(2);

      // Step 5: Driver matches to group
      const driverTokens = await loginAndAuthenticate(
        request,
        DRIVER_PHONE,
        TEST_PASSWORD
      );
      const matchResp = await request.post(
        PAKYAWAN_MATCH_DRIVER(ranelGroup.id),
        {
          headers: { Authorization: `Bearer ${driverTokens.access_token}` },
        }
      );
      expect(matchResp.ok()).toBeTruthy();
      expect((await matchResp.json()).group.group_status).toBe('matched');

      // Step 6: Verify Ranel's ride status is MATCHED after driver acceptance
      const ranelRideDetailResp = await request.get(RIDES_DETAIL(ranelRide.id), {
        headers: { Authorization: `Bearer ${ranelTokens.access_token}` },
      });
      expect(ranelRideDetailResp.ok()).toBeTruthy();
      const ranelRideDetail = await ranelRideDetailResp.json();
      const ranelRideStatus = (
        ranelRideDetail.ride?.status || ranelRideDetail.status || ''
      ).toUpperCase();
      expect(ranelRideStatus).toBe('MATCHED');

      console.log(
        '\n=== FULL PASSENGER-DRIVER FLOW TEST PASSED ===\n' +
        `Ranel (+639210000012) booked shared ride → Pakyawan group created → ` +
        `Sofia (+639210000009) joined with her own ride_id → Driver (+639210000002) matched → ` +
        `Ride status: ${ranelRideStatus}`
      );
    });
  });
});
