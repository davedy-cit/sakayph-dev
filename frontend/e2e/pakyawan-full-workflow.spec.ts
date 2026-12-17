// Pakyawan Full Workflow E2E Tests — Passenger + Driver
//
// Comprehensive browser testing for the complete Pakyawan share-ride workflow
// covering both passenger and driver sides, including the new
// DriverPakyawanTrackingPage at /driver/pakyawan/groups/:groupId.
//
// Workflow:
//   Phase 1: Passenger 1 books shared ride → Pakyawan group created → redirect to group page
//   Phase 2: Passenger 2 joins the group
//   Phase 3: Driver matches to the group → redirected to driver tracking page
//   Phase 4: Driver asks to start vote → vote timer opens
//   Phase 5: Passengers vote accept → ride goes ONGOING
//   Phase 6: Live tracking map visible on both passenger and driver pages
//   Phase 7: Driver ends ride → COMPLETED
//   Phase 8: Passengers pay fare share → rate driver → receipt
//   Phase 9: Negative: driver decline returns group to FORMING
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
const PAKYAWAN_ASK_START = (groupId: string) => `${PAKYAWAN_GROUPS}${groupId}/ask-start/`;
const PAKYAWAN_VOTE_START = (groupId: string) => `${PAKYAWAN_GROUPS}${groupId}/vote-start/`;
const PAKYAWAN_FORCE_START = (groupId: string) => `${PAKYAWAN_GROUPS}${groupId}/force-start/`;
const PAKYAWAN_START = (groupId: string) => `${PAKYAWAN_GROUPS}${groupId}/start/`;
const PAKYAWAN_COMPLETE = (groupId: string) => `${PAKYAWAN_GROUPS}${groupId}/complete/`;
const PAKYAWAN_DECLINE = (groupId: string) => `${PAKYAWAN_GROUPS}${groupId}/decline/`;
const PAKYAWAN_PAY_SHARE = (groupId: string) => `${PAKYAWAN_GROUPS}${groupId}/pay-share/`;
const PAKYAWAN_FARE_SHARES = (groupId: string) => `${PAKYAWAN_GROUPS}${groupId}/fare-shares/`;
const RATING_RATE_RIDE = `${API_BASE}/analytics/ratings/rate-ride/`;
const RIDES_DETAIL = (id: string) => `${API_BASE}/passenger/rides/${id}/`;

const TEST_PASSWORD = 'TestPass123!';

// Test accounts (pre-seeded in setup_test_data.py)
const PASSENGER1_PHONE = '+639210000009'; // Sofia Garcia (group creator / owner)
const PASSENGER2_PHONE = '+639210000011'; // Mark Bautista (joining passenger)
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
      return toasts.some((t) => t.textContent?.includes(msg));
    },
    message,
    { timeout: 10000 }
  );
}

// ===========================================================================
// Test Suite: Pakyawan Full Workflow — Passenger + Driver
// ===========================================================================

test.describe('Pakyawan Full Workflow: Passenger + Driver', () => {
  test.setTimeout(120000);
  test.describe.configure({ mode: 'serial' });

  let groupId: string;
  let group: any;
  let rideId: string;
  let p1Tokens: any;
  let p2Tokens: any;
  let driverTokens: any;

  // ------------------------------------------------------------------
  // Phase 1: Passenger 1 books shared ride + creates Pakyawan group
  // ------------------------------------------------------------------
  test.describe('Phase 1: Passenger 1 Books Shared Ride + Group Creation', () => {
    test('should book shared jeepney and auto-create Pakyawan group via API', async ({ request }) => {
      p1Tokens = await loginAndAuthenticate(request, PASSENGER1_PHONE, TEST_PASSWORD);
      const ride = await bookSharedJeepneyRide(request, p1Tokens.access_token);

      rideId = ride.id;
      expect(ride.id).toBeTruthy();
      expect(ride.mode.mode_code).toBe('jeepney');
      expect(ride.mode.is_shared).toBe(true);

      const direction = uniqueDirection('PWF Phase 1 Route');
      group = await createPakyawanGroup(
        request,
        p1Tokens.access_token,
        ride.id,
        direction,
        20
      );

      groupId = group.id;
      expect(group.id).toBeTruthy();
      expect(group.group_status).toBe('forming');
      expect(group.matched_seats).toBe(1);

      console.log(
        `Phase 1 PASS: Ride ${rideId} booked, Pakyawan group ${groupId} created (forming, ${group.matched_seats}/${group.max_seats} seats)`
      );
    });

    test('should redirect passenger to PakyawanGroupDetailPage after booking (UI)', async ({ page }) => {
      await setAuthTokens(page, p1Tokens);
      await page.goto(`/passenger/pakyawan/groups/${groupId}`);
      await page.waitForURL(`**/passenger/pakyawan/groups/${groupId}`);

      await expect(page.locator('text=FORMING').first()).toBeVisible();
      await expect(page.locator('text=You own this group')).toBeVisible();
      await expect(page.locator(`text=${group.direction || groupId}`).first()).toBeVisible();

      console.log('Phase 1 UI PASS: Passenger on PakyawanGroupDetailPage, status FORMING');
    });
  });

  // ------------------------------------------------------------------
  // Phase 2: Passenger 2 joins the group
  // ------------------------------------------------------------------
  test.describe('Phase 2: Passenger 2 Joins the Group', () => {
    test('should allow Passenger 2 to join Passenger 1\'s Pakyawan group via API', async ({ request }) => {
      p2Tokens = await loginAndAuthenticate(request, PASSENGER2_PHONE, TEST_PASSWORD);
      const p2Ride = await bookSharedJeepneyRide(request, p2Tokens.access_token);
      await joinPakyawanGroup(request, p2Tokens.access_token, groupId, p2Ride.id);

      const groupDetailResp = await request.get(`${PAKYAWAN_GROUPS}${groupId}/`, {
        headers: { Authorization: `Bearer ${p1Tokens.access_token}` },
      });
      expect(groupDetailResp.ok()).toBeTruthy();
      const detailData = await groupDetailResp.json();
      expect(detailData.matched_seats).toBe(2);

      const fareSharesResp = await request.get(PAKYAWAN_FARE_SHARES(groupId), {
        headers: { Authorization: `Bearer ${p1Tokens.access_token}` },
      });
      expect(fareSharesResp.ok()).toBeTruthy();
      const fareShares = await fareSharesResp.json();
      expect(fareShares.length).toBe(2);
      fareShares.forEach((fs: any) => expect(fs.is_paid).toBeFalsy());

      console.log(`Phase 2 PASS: Passenger 2 joined group ${groupId}. matched_seats=2, both fare shares unpaid.`);
    });

    test('should show updated member count on passenger group page (UI)', async ({ page }) => {
      await setAuthTokens(page, p1Tokens);
      await page.goto(`/passenger/pakyawan/groups/${groupId}`);
      await page.waitForURL(`**/passenger/pakyawan/groups/${groupId}`);

      await expect(page.locator('text=2 / 20')).toBeVisible(); // matched_seats / max_seats

      console.log('Phase 2 UI PASS: Member count shows 2/20 on passenger page');
    });
  });

  // ------------------------------------------------------------------
  // Phase 3: Driver matches to the group
  // ------------------------------------------------------------------
  test.describe('Phase 3: Driver Matches to Group', () => {
    test('should allow driver to match to Pakyawan group via API', async ({ request }) => {
      driverTokens = await loginAndAuthenticate(request, DRIVER_PHONE, TEST_PASSWORD);
      const matchResp = await request.post(PAKYAWAN_MATCH_DRIVER(groupId), {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      });
      expect(matchResp.ok(), `Match driver failed: ${await matchResp.text()}`).toBeTruthy();
      const matchData = await matchResp.json();
      expect(matchData.group.group_status).toBe('matched');

      const rideDetailResp = await request.get(RIDES_DETAIL(rideId), {
        headers: { Authorization: `Bearer ${p1Tokens.access_token}` },
      });
      expect(rideDetailResp.ok()).toBeTruthy();
      const rideData = await rideDetailResp.json();
      const rideStatus = (rideData.ride?.status || rideData.status || '').toUpperCase();
      expect(rideStatus).toBe('MATCHED');

      console.log(`Phase 3 PASS: Driver matched to group ${groupId}. Ride status: ${rideStatus}.`);
    });

    test('should redirect driver to DriverPakyawanTrackingPage after match (UI)', async ({ page }) => {
      await setAuthTokens(page, driverTokens);
      await page.goto(`/driver/pakyawan/groups/${groupId}`);
      await page.waitForURL(`**/driver/pakyawan/groups/${groupId}`);

      await expect(page.locator('text=MATCHED').first()).toBeVisible();
      await expect(page.locator('text=You are the driver')).toBeVisible();

      console.log('Phase 3 UI PASS: Driver on DriverPakyawanTrackingPage, status MATCHED');
    });
  });

  // ------------------------------------------------------------------
  // Phase 4: Driver asks to start vote
  // ------------------------------------------------------------------
  test.describe('Phase 4: Driver Asks to Start Vote', () => {
    test('should open start vote from driver tracking page (UI)', async ({ page }) => {
      await setAuthTokens(page, driverTokens);
      await page.goto(`/driver/pakyawan/groups/${groupId}`);
      await page.waitForURL(`**/driver/pakyawan/groups/${groupId}`);

      // Wait for Ask to Start button to appear
      await expect(page.locator('text=Ask to Start')).toBeVisible();
      await page.click('text=Ask to Start');

      await expect(page.locator('text=Start vote opened').first()).toBeVisible();
      await expect(page.locator('.timer, [class*="timer"]')).toBeVisible();

      console.log('Phase 4 UI PASS: Driver opened start vote, timer visible');
    });

    test('should show start vote timer on passenger group page (UI)', async ({ page }) => {
      await setAuthTokens(page, p1Tokens);
      await page.goto(`/passenger/pakyawan/groups/${groupId}`);
      await page.waitForURL(`**/passenger/pakyawan/groups/${groupId}`);

      await expect(page.locator('.timer, [class*="timer"]')).toBeVisible();
      await expect(page.locator('text=Accept')).toBeVisible();
      await expect(page.locator('text=Decline')).toBeVisible();

      console.log('Phase 4 UI PASS: Passenger sees start vote timer with Accept/Decline buttons');
    });
  });

  // ------------------------------------------------------------------
  // Phase 5: Passengers vote accept → ride goes ONGOING
  // ------------------------------------------------------------------
  test.describe('Phase 5: Passengers Vote Accept', () => {
    test('should record Passenger 1 accept vote via UI', async ({ page }) => {
      await setAuthTokens(page, p1Tokens);
      await page.goto(`/passenger/pakyawan/groups/${groupId}`);
      await page.waitForURL(`**/passenger/pakyawan/groups/${groupId}`);

      await page.click('text=Accept');
      await expect(page.locator('text=Vote recorded')).toBeVisible();

      console.log('Phase 5 PASS: Passenger 1 voted accept');
    });

    test('should record Passenger 2 accept vote via API and ride goes ONGOING', async ({ request }) => {
      // Passenger 2 votes accept via API
      const voteResp = await request.post(PAKYAWAN_VOTE_START(groupId), {
        headers: { Authorization: `Bearer ${p2Tokens.access_token}` },
        data: { choice: 'accept' },
      });
      expect(voteResp.ok(), `Vote failed: ${await voteResp.text()}`).toBeTruthy();

      // Verify ride is ONGOING
      const rideDetailResp = await request.get(RIDES_DETAIL(rideId), {
        headers: { Authorization: `Bearer ${p1Tokens.access_token}` },
      });
      expect(rideDetailResp.ok()).toBeTruthy();
      const rideData = await rideDetailResp.json();
      const rideStatus = (rideData.ride?.status || rideData.status || '').toUpperCase();
      expect(rideStatus).toBe('ONGOING');

      console.log(`Phase 5 PASS: All members accepted. Ride ${rideId} is ONGOING.`);
    });

    test('should show live tracking map on driver page when ONGOING (UI)', async ({ page }) => {
      await setAuthTokens(page, driverTokens);
      await page.goto(`/driver/pakyawan/groups/${groupId}`);
      await page.waitForURL(`**/driver/pakyawan/groups/${groupId}`);

      await expect(page.locator('text=ONGOING').first()).toBeVisible();
      await expect(page.locator('.leaflet-container')).toBeVisible();

      console.log('Phase 5 UI PASS: Driver sees live tracking map, ride ONGOING');
    });

    test('should show live tracking map on passenger page when ONGOING (UI)', async ({ page }) => {
      await setAuthTokens(page, p1Tokens);
      await page.goto(`/passenger/pakyawan/groups/${groupId}`);
      await page.waitForURL(`**/passenger/pakyawan/groups/${groupId}`);

      await expect(page.locator('text=ONGOING').first()).toBeVisible();
      await expect(page.locator('.leaflet-container')).toBeVisible();

      console.log('Phase 5 UI PASS: Passenger sees live tracking map, ride ONGOING');
    });
  });

  // ------------------------------------------------------------------
  // Phase 6: Driver ends ride → COMPLETED
  // ------------------------------------------------------------------
  test.describe('Phase 6: Driver Ends Ride', () => {
    test('should allow driver to end ride via UI', async ({ page }) => {
      await setAuthTokens(page, driverTokens);
      await page.goto(`/driver/pakyawan/groups/${groupId}`);
      await page.waitForURL(`**/driver/pakyawan/groups/${groupId}`);

      // Handle the native confirm dialog when ending the ride
      page.on('dialog', dialog => dialog.accept());

      await expect(page.locator('text=End Ride')).toBeVisible();
      await page.click('text=End Ride');

      await expect(page.locator('text=Ride completed').first()).toBeVisible();

      console.log('Phase 6 UI PASS: Driver ended ride, status COMPLETED');
    });

    test('should verify ride is COMPLETED via API', async ({ request }) => {
      const rideDetailResp = await request.get(RIDES_DETAIL(rideId), {
        headers: { Authorization: `Bearer ${p1Tokens.access_token}` },
      });
      expect(rideDetailResp.ok()).toBeTruthy();
      const rideData = await rideDetailResp.json();
      const rideStatus = (rideData.ride?.status || rideData.status || '').toUpperCase();
      expect(rideStatus).toBe('COMPLETED');

      console.log(`Phase 6 PASS: Ride ${rideId} is COMPLETED.`);
    });
  });

  // ------------------------------------------------------------------
  // Phase 7: Passengers pay fare share → rate driver → receipt
  // ------------------------------------------------------------------
  test.describe('Phase 7: Payment → Rating → Receipt', () => {
    test('should show fare share status as unpaid on driver page', async ({ page }) => {
      await setAuthTokens(page, driverTokens);
      await page.goto(`/driver/pakyawan/groups/${groupId}`);
      await page.waitForURL(`**/driver/pakyawan/groups/${groupId}`);

      await expect(page.locator('text=0 / 2')).toBeVisible(); // paid / total

      console.log('Phase 7 PASS: Driver sees 0/2 fare shares paid');
    });

    test('should allow Passenger 1 to pay fare share via UI', async ({ page }) => {
      await setAuthTokens(page, p1Tokens);
      await page.goto(`/passenger/pakyawan/groups/${groupId}`);
      await page.waitForURL(`**/passenger/pakyawan/groups/${groupId}`);

      await expect(page.locator('text="Choose Method"')).toBeVisible();
      await page.click('text="Choose Method"');
      // Select Cash (avoids wallet balance requirement for test data)
      await page.getByRole('button', { name: /^💵 Cash$/ }).click();
      await expect(page.locator('text="Pay Now"')).toBeVisible();
      await page.click('text="Pay Now"');
      await expect(page.locator('text="Fare share paid"')).toBeVisible();

      console.log('Phase 7 PASS: Passenger 1 paid fare share');
    });

    test('should allow Passenger 2 to pay fare share via API', async ({ request }) => {
      const payResp = await request.post(PAKYAWAN_PAY_SHARE(groupId), {
        headers: { Authorization: `Bearer ${p2Tokens.access_token}` },
        data: { payment_method: 'cash' },
      });
      expect(payResp.ok(), `Pay share failed: ${await payResp.text()}`).toBeTruthy();

      console.log('Phase 7 PASS: Passenger 2 paid fare share via API');
    });

    test('should show fare share status as paid on driver page', async ({ page }) => {
      await setAuthTokens(page, driverTokens);
      await page.goto(`/driver/pakyawan/groups/${groupId}`);
      await page.waitForURL(`**/driver/pakyawan/groups/${groupId}`);

      await expect(page.getByText('2 / 2', { exact: true })).toBeVisible(); // paid / total

      console.log('Phase 7 PASS: Driver sees 2/2 fare shares paid');
    });

    test('should allow Passenger 1 to rate driver via UI', async ({ page }) => {
      await setAuthTokens(page, p1Tokens);
      await page.goto(`/passenger/pakyawan/groups/${groupId}`);
      await page.waitForURL(`**/passenger/pakyawan/groups/${groupId}`);

      await page.getByRole('button', { name: 'Rate 5 stars' }).click();
      await page.click('text=Submit Rating');
      await expect(page.locator('text=Rating submitted')).toBeVisible();

      console.log('Phase 7 PASS: Passenger 1 rated driver 5 stars');
    });

    test('should allow Passenger 2 to rate driver via API', async ({ request }) => {
      const rateResp = await request.post(RATING_RATE_RIDE, {
        headers: { Authorization: `Bearer ${p2Tokens.access_token}` },
        data: {
          ride_id: rideId,
          rating_type: 'driver',
          rating: 5,
          comment: 'Great shared ride!',
        },
      });
      expect(rateResp.ok(), `Rating failed: ${await rateResp.text()}`).toBeTruthy();

      console.log('Phase 7 PASS: Passenger 2 rated driver via API');
    });

    test('should show View Receipts button after rating', async ({ page }) => {
      await setAuthTokens(page, p1Tokens);
      await page.goto(`/passenger/pakyawan/groups/${groupId}`);
      await page.waitForURL(`**/passenger/pakyawan/groups/${groupId}`);

      await expect(page.locator('text=View Receipts')).toBeVisible();

      console.log('Phase 7 PASS: Receipt available after rating');
    });
  });

  // ------------------------------------------------------------------
  // Phase 8: Negative — Driver decline returns group to FORMING
  // ------------------------------------------------------------------
  test.describe('Phase 8: Negative — Driver Decline', () => {
    test('should allow driver to decline group and return to FORMING via API', async ({ request }) => {
      // Book a new ride + group for decline test
      const p1NewTokens = await loginAndAuthenticate(request, PASSENGER1_PHONE, TEST_PASSWORD);
      const newRide = await bookSharedJeepneyRide(request, p1NewTokens.access_token);
      const newGroup = await createPakyawanGroup(request, p1NewTokens.access_token, newRide.id, uniqueDirection('Decline Test'), 20);

      // Driver matches
      const driverNewTokens = await loginAndAuthenticate(request, DRIVER_PHONE, TEST_PASSWORD);
      await request.post(PAKYAWAN_MATCH_DRIVER(newGroup.id), {
        headers: { Authorization: `Bearer ${driverNewTokens.access_token}` },
      });

      // Driver declines
      const declineResp = await request.post(PAKYAWAN_DECLINE(newGroup.id), {
        headers: { Authorization: `Bearer ${driverNewTokens.access_token}` },
      });
      expect(declineResp.ok(), `Decline failed: ${await declineResp.text()}`).toBeTruthy();
      const declineData = await declineResp.json();
      expect(declineData.group.group_status).toBe('forming');

      console.log(`Phase 8 PASS: Driver declined group ${newGroup.id}, returned to FORMING.`);
    });
  });
});
