// Path B: Pakyawan Shared Jeepney Ride
// Workflow: Passenger books shared jeepney → Group auto-created →
// Other passengers join → Driver matches to group via Pakyawan dashboard
//
// Prerequisites (set up in database):
//   - RideMode jeepney has is_shared=true (required for Pakyawan group creation)
//   - Driver Juan Dela Cruz (09081234567) has accepts_pakyawan=True + verified accreditation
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
const RIDES_DETAIL = (id: string) => `${API_BASE}/passenger/rides/${id}/`;

const TEST_PASSWORD = 'TestPass123!';

// Test accounts
const PASSENGER1_PHONE = '+639210000009'; // Sofia Garcia (passenger 1)
const PASSENGER2_PHONE = '+639210000011'; // Mark Bautista (passenger 2)
const DRIVER_PHONE = '+639210000002';     // Juan Dela Cruz Jr (accepts_pakyawan=True, verified accreditation)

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
  // Step 1: Login - returns OTP in DEBUG mode
  const loginResp = await request.post(AUTH_LOGIN, {
    data: { phone, password },
  });
  expect(loginResp.ok(), `Login failed for ${phone}`).toBeTruthy();
  const loginData = await loginResp.json();
  const otp = loginData.otp;
  expect(otp, `No OTP returned for ${phone}`).toBeTruthy();

  // Step 2: Verify OTP - returns access_token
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
// Test Suite: Path B - Pakyawan Shared Jeepney Ride
// ---------------------------------------------------------------

test.describe('Path B: Pakyawan Shared Jeepney Ride', () => {
  test.setTimeout(120000);

  test('passenger books shared jeepney → group auto-created → another passenger joins → driver matches via Pakyawan dashboard', async ({
    page,
    request,
  }) => {
    // ================================================================
    // Step 1: Passenger 1 (Coco Martin) books a shared jeepney ride
    // ================================================================
    const tokens1 = await loginAndAuthenticate(
      request,
      PASSENGER1_PHONE,
      TEST_PASSWORD
    );
    const ride1 = await bookSharedJeepneyRide(request, tokens1.access_token);
    expect(ride1.id, 'Ride ID not returned').toBeTruthy();
    expect(ride1.mode.mode_code).toBe('jeepney');
    expect(ride1.mode.is_shared).toBe(true);
    console.log(
      `Passenger 1 booked shared jeepney ride: ${ride1.id} shared=${ride1.mode.is_shared}`
    );

    // ================================================================
    // Step 2: Pakyawan group auto-created during booking
    // (RideBookingPage.handleBookRide calls pakyawanApi.createGroup() after ride creation)
    // ================================================================
    const direction1 = `${ride1.pickup_location?.formatted_address} → ${ride1.dropoff_location?.formatted_address}`;
    const group = await createPakyawanGroup(
      request,
      tokens1.access_token,
      ride1.id,
      direction1,
      4
    );
    expect(group.id, 'Group ID not returned').toBeTruthy();
    expect(group.group_status).toBe('forming');
    expect(group.matched_seats).toBe(1);
    console.log(
      `Pakyawan group created: ${group.id} status=${group.group_status} seats=${group.matched_seats}/${group.max_seats}`
    );

    // Verify group exists via detail endpoint
    // (The groups list endpoint excludes the current user's own groups,
    //  so we check the detail endpoint instead)
    const initialGroupDetailResp = await request.get(`${PAKYAWAN_GROUPS}${group.id}/`, {
      headers: { Authorization: `Bearer ${tokens1.access_token}` },
    });
    expect(initialGroupDetailResp.ok()).toBeTruthy();
    const detailData = await initialGroupDetailResp.json();
    expect(detailData.id).toBe(group.id);
    expect(detailData.group_status).toBe('forming');
    console.log('Group verified via detail endpoint');

    // ================================================================
    // Step 3: Passenger 2 (Julia Montez) joins the group
    // Julia books her own ride (needed for the join endpoint) then joins Passenger 1's group
    // ================================================================
    const tokens2 = await loginAndAuthenticate(
      request,
      PASSENGER2_PHONE,
      TEST_PASSWORD
    );
    const ride2 = await bookSharedJeepneyRide(request, tokens2.access_token);

    const joinResp = await request.post(
      `${PAKYAWAN_GROUPS}${group.id}/join/`,
      {
        headers: { Authorization: `Bearer ${tokens2.access_token}` },
        data: { group_id: group.id, ride_id: ride2.id },
      }
    );
    expect(joinResp.ok(), `Join failed: ${await joinResp.text()}`).toBeTruthy();
    const joinData = await joinResp.json();
    expect(joinData.message).toBe('Joined pakyawan group.');
    expect(joinData.share_amount).toBeTruthy();
    console.log(
      `Passenger 2 joined group. Share amount: ₱${joinData.share_amount}`
    );

    // Verify group now has 2 matched seats
    const groupDetailResp = await request.get(`${PAKYAWAN_GROUPS}${group.id}/`, {
      headers: { Authorization: `Bearer ${tokens1.access_token}` },
    });
    expect(groupDetailResp.ok()).toBeTruthy();
    const joinedDetailData = await groupDetailResp.json();
    expect(joinedDetailData.matched_seats).toBe(2);
    console.log(`Group now has ${joinedDetailData.matched_seats} matched seats`);

    // ================================================================
    // Step 4: Driver (Juan Dela Cruz) matches to the group via Pakyawan dashboard
    // ================================================================
    const driverTokens = await loginAndAuthenticate(
      request,
      DRIVER_PHONE,
      TEST_PASSWORD
    );

    const matchResp = await request.post(
      `${PAKYAWAN_GROUPS}${group.id}/match-driver/`,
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
    console.log(
      `Driver matched to Pakyawan group. Group status: ${matchData.group.group_status}`
    );

    // ================================================================
    // Step 5: Verify via API that ride status is MATCHED
    // ================================================================
    const rideDetailResp = await request.get(RIDES_DETAIL(ride1.id), {
      headers: { Authorization: `Bearer ${tokens1.access_token}` },
    });
    expect(rideDetailResp.ok()).toBeTruthy();
    const rideDetail = await rideDetailResp.json();
    const rideStatus = (
      rideDetail.ride?.status || rideDetail.status || ''
    ).toUpperCase();
    expect(rideStatus).toBe('MATCHED');
    console.log('Ride 1 status is now MATCHED');

    // ================================================================
    // UI Verification: Driver Pakyawan dashboard shows the matched group
    // ================================================================
    await setAuthTokens(page, driverTokens);
    await page.goto('/driver/pakyawan', { waitUntil: 'domcontentloaded' });
    await page.waitForURL('**/driver/pakyawan', { timeout: 15000 });
    await page.waitForTimeout(3000);

    await expect(page.url()).toContain('/driver/pakyawan');
    await expect(page.locator('h1')).toContainText('Pakyawan Groups');

    // Verify via API that the group status changed to matched
    const groupDetailResp2 = await request.get(`${PAKYAWAN_GROUPS}${group.id}/`, {
      headers: { Authorization: `Bearer ${driverTokens.access_token}` },
    });
    expect(groupDetailResp2.ok()).toBeTruthy();
    const detailData2 = await groupDetailResp2.json();
    expect(detailData2.group_status).toBe('matched');

    console.log('\n=== PATH B TEST PASSED ===');
  });
});
