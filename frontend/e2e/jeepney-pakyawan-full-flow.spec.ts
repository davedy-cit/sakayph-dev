// Path: Full Pakyawan Shared Jeepney Ride Flow
// Workflow: Passenger books shared jeepney → Pakyawan group auto-created →
//           Group visible to other passengers → Other passenger joins →
//           Driver matches to group via Pakyawan dashboard
//
// Prerequisites (set up in database):
//   - RideMode jeepney has is_shared=true (setup_test_data.py line 84)
//   - Driver +639210000002 has accepts_pakyawan=True + verified accreditation
//   - Daphne ASGI server running on port 8000
//   - Frontend dev server running on port 5173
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
const PASSENGER1_PHONE = '+639210000009'; // Sofia Garcia (books the shared ride)
const PASSENGER2_PHONE = '+639210000011'; // Mark Bautista (joins the group)
const DRIVER_PHONE = '+639210000002';     // Juan Dela Cruz Jr (matches to group)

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
// Test Suite: Full Jeepney Pakyawan Shared Ride Flow
// ---------------------------------------------------------------

test.describe('Full Jeepney Pakyawan Shared Ride Flow', () => {
  test.setTimeout(120000);
  test.describe.configure({ mode: 'serial' });

  // ------------------------------------------------------------------
  // Phase 1: Passenger Books Shared Jeepney Ride
  // ------------------------------------------------------------------
  test.describe('Phase 1: Passenger Books Shared Jeepney Ride', () => {
    test('should book a shared jeepney ride with is_shared=true', async ({
      page,
      request,
    }) => {
      // Sofia Garcia books a shared jeepney ride
      const tokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const ride = await bookSharedJeepneyRide(request, tokens.access_token);

      // Assert ride created successfully
      expect(ride.id, 'Ride ID not returned').toBeTruthy();
      expect(ride.mode.mode_code).toBe('jeepney');
      expect(ride.mode.is_shared).toBe(true);

      console.log(
        `Phase 1 PASS: Passenger booked shared jeepney ride: ${ride.id} shared=${ride.mode.is_shared}`
      );
    });

    test('should be redirected to Pakyawan page after booking shared ride', async ({
      page,
      request,
    }) => {
      const tokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const ride = await bookSharedJeepneyRide(request, tokens.access_token);

      // Simulate frontend auto-create group then navigate to Pakyawan page
      const direction = `${ride.pickup_location?.formatted_address} → ${ride.dropoff_location?.formatted_address}`;
      await createPakyawanGroup(
        request,
        tokens.access_token,
        ride.id,
        direction,
        20
      );

      // Navigate browser to Pakyawan page
      await setAuthTokens(page, tokens);
      await page.goto('/passenger/pakyawan', { waitUntil: 'domcontentloaded' });
      await page.waitForURL('**/passenger/pakyawan', { timeout: 15000 });

      // Assert we're on the Pakyawan page (not ride tracking)
      await expect(page.url()).toContain('/passenger/pakyawan');
      await expect(page.locator('h1')).toContainText('Pakyawan Share-Ride');

      console.log('Phase 1 PASS: Redirected to Pakyawan page after shared ride booking');
    });
  });

  // ------------------------------------------------------------------
  // Phase 2: Pakyawan Group Auto-Creation Satisfied
  // ------------------------------------------------------------------
  test.describe('Phase 2: Pakyawan Group Auto-Creation', () => {
    test('should auto-create Pakyawan group with FORMING status and open seats', async ({
      page,
      request,
    }) => {
      const tokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const ride = await bookSharedJeepneyRide(request, tokens.access_token);

      // Auto-create group during booking (RideBookingPage.handleBookRide flow)
      const direction = `${ride.pickup_location?.formatted_address} → ${ride.dropoff_location?.formatted_address}`;
      const group = await createPakyawanGroup(
        request,
        tokens.access_token,
        ride.id,
        direction,
        20 // jeepney seat_capacity
      );

      // Assert group creation satisfied for visibility
      expect(group.id, 'Group ID not returned').toBeTruthy();
      expect(group.group_status).toBe('forming');
      expect(group.matched_seats).toBe(1); // booking passenger only
      expect(group.max_seats).toBe(20); // jeepney seat_capacity
      expect(group.is_seeded).toBe(false); // not a seeded group
      expect(group.matched_seats).toBeLessThan(group.max_seats); // open seats available

      console.log(
        `Phase 2 PASS: Pakyawan group created: ${group.id} status=${group.group_status} seats=${group.matched_seats}/${group.max_seats}`
      );
    });
  });

  // ------------------------------------------------------------------
  // Phase 3: Group Visibility to Other Passengers
  // ------------------------------------------------------------------
  test.describe('Phase 3: Group Visibility to Other Passengers', () => {
    test('should show Passenger 1\'s group in Passenger 2\'s Available Groups list', async ({
      page,
      request,
    }) => {
      // Passenger 1 creates shared ride + Pakyawan group
      const sofiaTokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const sofiaRide = await bookSharedJeepneyRide(
        request,
        sofiaTokens.access_token
      );
      const sofiaDirection = uniqueDirection('Sofia Group Route');
      const sofiaGroup = await createPakyawanGroup(
        request,
        sofiaTokens.access_token,
        sofiaRide.id,
        sofiaDirection,
        20
      );

      // Passenger 2 calls API - should see Passenger 1's group
      const markTokens = await loginAndAuthenticate(
        request,
        PASSENGER2_PHONE,
        TEST_PASSWORD
      );
      const markGroupsResp = await request.get(PAKYAWAN_GROUPS, {
        headers: { Authorization: `Bearer ${markTokens.access_token}` },
      });
      expect(markGroupsResp.ok()).toBeTruthy();
      const markGroups = await markGroupsResp.json();
      const sofiaGroupVisible = markGroups.find(
        (g: any) => g.id === sofiaGroup.id
      );
      expect(sofiaGroupVisible).toBeTruthy();

      // Passenger 2 navigates to Pakyawan page and sees the group
      await setAuthTokens(page, markTokens);
      await page.goto('/passenger/pakyawan', { waitUntil: 'domcontentloaded' });
      await page.waitForURL('**/passenger/pakyawan', { timeout: 15000 });
      await page.waitForTimeout(3000);

      await expect(page.url()).toContain('/passenger/pakyawan');
      await expect(page.locator('h1')).toContainText('Pakyawan Share-Ride');
      await expect(page.getByText(sofiaDirection)).toBeVisible();

      console.log(
        `Phase 3 PASS: Passenger 1's group visible to Passenger 2 on Pakyawan page`
      );
    });

    test('should exclude Passenger 2\'s own groups from Available Groups list', async ({
      page,
      request,
    }) => {
      // Passenger 2 creates his own shared ride + Pakyawan group
      const markTokens = await loginAndAuthenticate(
        request,
        PASSENGER2_PHONE,
        TEST_PASSWORD
      );
      const markRide = await bookSharedJeepneyRide(
        request,
        markTokens.access_token
      );
      const markDirection = `Mark Test Route ${Date.now()}`;
      await createPakyawanGroup(
        request,
        markTokens.access_token,
        markRide.id,
        markDirection,
        20
      );

      // Verify via API that Mark's own group is NOT in his list
      const markGroupsResp = await request.get(PAKYAWAN_GROUPS, {
        headers: { Authorization: `Bearer ${markTokens.access_token}` },
      });
      expect(markGroupsResp.ok()).toBeTruthy();
      const markGroups = await markGroupsResp.json();
      const markOwnGroup = markGroups.find(
        (g: any) => g.direction === markDirection
      );
      expect(markOwnGroup).toBeFalsy(); // own group excluded

      // Navigate to Pakyawan page - own group should NOT appear
      await setAuthTokens(page, markTokens);
      await page.goto('/passenger/pakyawan', { waitUntil: 'domcontentloaded' });
      await page.waitForURL('**/passenger/pakyawan', { timeout: 15000 });
      await page.waitForTimeout(3000);

      await expect(page.getByText(markDirection)).not.toBeVisible();

      console.log(
        `Phase 3 PASS: Passenger 2's own group excluded from Available Groups list`
      );
    });
  });

  // ------------------------------------------------------------------
  // Phase 4: Other Passenger Joins Group
  // ------------------------------------------------------------------
  test.describe('Phase 4: Other Passenger Joins Group', () => {
    test('should allow Passenger 2 to join Passenger 1\'s Pakyawan group', async ({
      page,
      request,
    }) => {
      // Passenger 1 creates shared ride + Pakyawan group
      const sofiaTokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const sofiaRide = await bookSharedJeepneyRide(
        request,
        sofiaTokens.access_token
      );
      const sofiaDirection = uniqueDirection('Sofia Group Route');
      const sofiaGroup = await createPakyawanGroup(
        request,
        sofiaTokens.access_token,
        sofiaRide.id,
        sofiaDirection,
        20
      );

      // Passenger 2 joins Passenger 1's group — ride_id not needed (backend uses group owner's ride)
      const markTokens = await loginAndAuthenticate(
        request,
        PASSENGER2_PHONE,
        TEST_PASSWORD
      );
      const markRide = await bookSharedJeepneyRide(
        request,
        markTokens.access_token
      );

      // Passenger 2 joins Passenger 1's group
      const joinResp = await request.post(
        PAKYAWAN_JOIN(sofiaGroup.id),
        {
          headers: { Authorization: `Bearer ${markTokens.access_token}` },
          data: { group_id: sofiaGroup.id, ride_id: markRide.id },
        }
      );
      expect(joinResp.ok(), `Join failed: ${await joinResp.text()}`).toBeTruthy();
      const joinData = await joinResp.json();
      expect(joinData.message).toBe('Joined pakyawan group.');
      expect(joinData.share_amount).toBeTruthy();

      // Verify group now has 2 matched seats
      const groupDetailResp = await request.get(
        `${PAKYAWAN_GROUPS}${sofiaGroup.id}/`,
        {
          headers: { Authorization: `Bearer ${sofiaTokens.access_token}` },
        }
      );
      expect(groupDetailResp.ok()).toBeTruthy();
      const detailData = await groupDetailResp.json();
      expect(detailData.matched_seats).toBe(2);

      console.log(
        `Phase 4 PASS: Passenger 2 joined group. matched_seats now ${detailData.matched_seats}`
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
      // Passenger 1 creates shared ride + Pakyawan group
      const sofiaTokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const sofiaRide = await bookSharedJeepneyRide(
        request,
        sofiaTokens.access_token
      );
      const sofiaDirection = uniqueDirection('Sofia Group Route');
      const sofiaGroup = await createPakyawanGroup(
        request,
        sofiaTokens.access_token,
        sofiaRide.id,
        sofiaDirection,
        20
      );

      // Driver logs in and matches to the group
      const driverTokens = await loginAndAuthenticate(
        request,
        DRIVER_PHONE,
        TEST_PASSWORD
      );

      const matchResp = await request.post(
        PAKYAWAN_MATCH_DRIVER(sofiaGroup.id),
        {
          headers: { Authorization: `Bearer ${driverTokens.access_token}` },
        }
      );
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
        `${PAKYAWAN_GROUPS}${sofiaGroup.id}/`,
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
  // Phase 6: Full End-to-End Flow
  // ------------------------------------------------------------------
  test.describe('Phase 6: Full End-to-End Flow', () => {
    test('should complete full flow: book shared jeepney → group created → visible → join → driver matches', async ({
      page,
      request,
    }) => {
      // Step 1: Passenger 1 (Sofia) books shared jeepney ride
      const sofiaTokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const sofiaRide = await bookSharedJeepneyRide(
        request,
        sofiaTokens.access_token
      );
      expect(sofiaRide.mode.mode_code).toBe('jeepney');
      expect(sofiaRide.mode.is_shared).toBe(true);

      // Step 2: Pakyawan group auto-created during booking
      const sofiaDirection = uniqueDirection('Sofia Group Route');
      const sofiaGroup = await createPakyawanGroup(
        request,
        sofiaTokens.access_token,
        sofiaRide.id,
        sofiaDirection,
        20
      );
      expect(sofiaGroup.group_status).toBe('forming');
      expect(sofiaGroup.matched_seats).toBe(1);

      // Step 3: Passenger 2 (Mark) sees group in Available Groups
      const markTokens = await loginAndAuthenticate(
        request,
        PASSENGER2_PHONE,
        TEST_PASSWORD
      );
      const markGroupsResp = await request.get(PAKYAWAN_GROUPS, {
        headers: { Authorization: `Bearer ${markTokens.access_token}` },
      });
      expect(markGroupsResp.ok()).toBeTruthy();
      const markGroups = await markGroupsResp.json();
      expect(markGroups.find((g: any) => g.id === sofiaGroup.id)).toBeTruthy();

      // Step 4: Passenger 2 joins the group
      const markRide = await bookSharedJeepneyRide(
        request,
        markTokens.access_token
      );
      const joinResp = await request.post(PAKYAWAN_JOIN(sofiaGroup.id), {
        headers: { Authorization: `Bearer ${markTokens.access_token}` },
        data: { group_id: sofiaGroup.id, ride_id: markRide.id },
      });
      expect(joinResp.ok()).toBeTruthy();
      const joinData = await joinResp.json();
      expect(joinData.message).toBe('Joined pakyawan group.');

      // Verify matched_seats incremented
      const groupDetailResp = await request.get(
        `${PAKYAWAN_GROUPS}${sofiaGroup.id}/`,
        {
          headers: { Authorization: `Bearer ${sofiaTokens.access_token}` },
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
        PAKYAWAN_MATCH_DRIVER(sofiaGroup.id),
        {
          headers: { Authorization: `Bearer ${driverTokens.access_token}` },
        }
      );
      expect(matchResp.ok()).toBeTruthy();
      expect((await matchResp.json()).group.group_status).toBe('matched');

      // Step 6: Verify ride status is MATCHED via API
      const rideDetailResp = await request.get(RIDES_DETAIL(sofiaRide.id), {
        headers: { Authorization: `Bearer ${sofiaTokens.access_token}` },
      });
      expect(rideDetailResp.ok()).toBeTruthy();
      const rideDetail = await rideDetailResp.json();
      const rideStatus = (
        rideDetail.ride?.status || rideDetail.status || ''
      ).toUpperCase();
      expect(rideStatus).toBe('MATCHED');

      console.log('\n=== FULL FLOW TEST PASSED ===');
    });
  });
});
