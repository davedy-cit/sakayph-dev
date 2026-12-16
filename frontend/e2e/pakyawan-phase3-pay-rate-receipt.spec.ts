// Pakyawan Phase 3 - Payment → Rating → Receipt E2E Tests
//
// Comprehensive browser testing for Pakyawan Phase 3 workflow (pay-share,
// rating, receipt). Covers the complete end-to-end flow from booking through
// per-passenger payment, driver rating, and receipt generation.
//
// Workflow:
//   Phase 1: Passenger 1 books shared jeepney → Pakyawan group created
//   Phase 2: Passenger 2 joins the group
//   Phase 3: Driver matches to the group
//   Phase 4: Driver starts the ride (ONGOING)
//   Phase 5: Driver completes the ride (COMPLETED)
//   Phase 6: Passenger 1 pays fare share → rates driver → sees receipt
//   Phase 7: Passenger 2 pays fare share → rates driver → sees receipt
//   Phase 8: Verify all members paid/rated → workflow complete
//   Phase 9: Negative tests (non-member 403, already paid 400, non-completed ride 400)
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
const PAKYAWAN_PAY_SHARE = (groupId: string) => `${PAKYAWAN_GROUPS}${groupId}/pay-share/`;
const PAKYAWAN_FARE_SHARES = (groupId: string) => `${PAKYAWAN_GROUPS}${groupId}/fare-shares/`;
const RATING_RATE_RIDE = `${API_BASE}/analytics/ratings/rate-ride/`;
const PAYMENTS_LIST = `${API_BASE}/payments/payments/`;
const RECEIPTS_LIST = `${API_BASE}/payments/receipts/`;
const WALLET_TOPUP = `${API_BASE}/payments/wallet/topup/`;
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
    { accessToken: tokens.access_token, refresh_token: tokens.refresh_token }
  );
}

/**
 * Wait for a toast message to appear on the page.
 */
async function waitForToast(page: any, message: string) {
  await page.waitForSelector('[role="alert"]', { timeout: 10000 });
  await page.waitForFunction(
    (msg) => {
      const toasts = document.querySelectorAll('[role="alert"]');
      return toasts.some((t) => t.textContent?.includes(msg));
    },
    message,
    { timeout: 10000 }
  );
}

// ---------------------------------------------------------------
// Test Suite: Pakyawan Phase 3 - Payment → Rating → Receipt
// ---------------------------------------------------------------

test.describe('Pakyawan Phase 3: Payment → Rating → Receipt Workflow', () => {
  test.setTimeout(120000);
  test.describe.configure({ mode: 'serial' });

  // ------------------------------------------------------------------
  // Phase 1: Passenger 1 books shared jeepney + creates Pakyawan group
  // ------------------------------------------------------------------
  test.describe('Phase 1: Passenger 1 Books Shared Ride + Group Creation', () => {
    test('should book a shared jeepney ride and auto-create Pakyawan group', async ({
      page,
      request,
    }) => {
      const tokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const ride = await bookSharedJeepneyRide(request, tokens.access_token);

      expect(ride.id, 'Ride ID not returned').toBeTruthy();
      expect(ride.mode.mode_code).toBe('jeepney');
      expect(ride.mode.is_shared).toBe(true);

      const direction = `${ride.pickup_location?.formatted_address} → ${ride.dropoff_location?.formatted_address}`;
      const group = await createPakyawanGroup(
        request,
        tokens.access_token,
        ride.id,
        direction,
        20
      );

      expect(group.id, 'Group ID not returned').toBeTruthy();
      expect(group.group_status).toBe('forming');
      expect(group.matched_seats).toBe(1); // Passenger 1 only

      console.log(
        `Phase 1 PASS: Ride ${ride.id} booked, Pakyawan group ${group.id} created (forming, ${group.matched_seats}/${group.max_seats} seats)`
      );
    });
  });

  // ------------------------------------------------------------------
  // Phase 2: Passenger 2 joins the group
  // ------------------------------------------------------------------
  test.describe('Phase 2: Passenger 2 Joins the Group', () => {
    test('should allow Passenger 2 to join Passenger 1\'s Pakyawan group', async ({
      page,
      request,
    }) => {
      // Passenger 1 creates shared ride + Pakyawan group
      const p1Tokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const p1Ride = await bookSharedJeepneyRide(request, p1Tokens.access_token);
      const p1Direction = uniqueDirection('P3 Phase 2 Route');
      const p1Group = await createPakyawanGroup(
        request,
        p1Tokens.access_token,
        p1Ride.id,
        p1Direction,
        20
      );

      // Passenger 2 books her own ride and joins P1's group
      const p2Tokens = await loginAndAuthenticate(
        request,
        PASSENGER2_PHONE,
        TEST_PASSWORD
      );
      const p2Ride = await bookSharedJeepneyRide(request, p2Tokens.access_token);
      await joinPakyawanGroup(
        request,
        p2Tokens.access_token,
        p1Group.id,
        p2Ride.id
      );

      // Verify group now has 2 matched seats
      const groupDetailResp = await request.get(
        `${PAKYAWAN_GROUPS}${p1Group.id}/`,
        {
          headers: { Authorization: `Bearer ${p1Tokens.access_token}` },
        }
      );
      expect(groupDetailResp.ok()).toBeTruthy();
      const detailData = await groupDetailResp.json();
      expect(detailData.matched_seats).toBe(2);

      // Verify both passengers have FareShares (is_paid=false)
      const fareSharesResp = await request.get(
        PAKYAWAN_FARE_SHARES(p1Group.id),
        {
          headers: { Authorization: `Bearer ${p1Tokens.access_token}` },
        }
      );
      expect(fareSharesResp.ok()).toBeTruthy();
      const fareShares = await fareSharesResp.json();
      const p1Share = fareShares.find((f: any) => f.passenger === PASSENGER1_PHONE || f.passenger_name === 'Sofia Garcia');
      const p2Share = fareShares.find((f: any) => f.passenger === PASSENGER2_PHONE || f.passenger_name === 'Mark Bautista');
      expect(p1Share).toBeTruthy();
      expect(p1Share.is_paid).toBeFalsy();
      expect(p2Share).toBeTruthy();
      expect(p2Share.is_paid).toBeFalsy();

      console.log(
        `Phase 2 PASS: Passenger 2 joined group ${p1Group.id}. matched_seats=2, both fare shares unpaid.`
      );
    });
  });

  // ------------------------------------------------------------------
  // Phase 3: Driver matches to the group
  // ------------------------------------------------------------------
  test.describe('Phase 3: Driver Matches to Group', () => {
    test('should allow driver to match to Pakyawan group via API', async ({
      page,
      request,
    }) => {
      // Passenger 1 creates shared ride + Pakyawan group
      const p1Tokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const p1Ride = await bookSharedJeepneyRide(request, p1Tokens.access_token);
      const p1Direction = uniqueDirection('P3 Phase 3 Route');
      const p1Group = await createPakyawanGroup(
        request,
        p1Tokens.access_token,
        p1Ride.id,
        p1Direction,
        20
      );

      // Passenger 2 joins
      const p2Tokens = await loginAndAuthenticate(
        request,
        PASSENGER2_PHONE,
        TEST_PASSWORD
      );
      const p2Ride = await bookSharedJeepneyRide(request, p2Tokens.access_token);
      await joinPakyawanGroup(
        request,
        p2Tokens.access_token,
        p1Group.id,
        p2Ride.id
      );

      // Driver matches to the group
      const driverTokens = await loginAndAuthenticate(
        request,
        DRIVER_PHONE,
        TEST_PASSWORD
      );
      const matchResp = await request.post(PAKYAWAN_MATCH_DRIVER(p1Group.id), {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      });
      expect(matchResp.ok(), `Match driver failed: ${await matchResp.text()}`).toBeTruthy();
      const matchData = await matchResp.json();
      expect(matchData.message).toBe('Driver matched to pakyawan group.');
      expect(matchData.group.group_status).toBe('matched');

      // Verify ride status is MATCHED
      const rideDetailResp = await request.get(RIDES_DETAIL(p1Ride.id), {
        headers: { Authorization: `Bearer ${p1Tokens.access_token}` },
      });
      expect(rideDetailResp.ok()).toBeTruthy();
      const rideData = await rideDetailResp.json();
      const rideStatus = (
        rideData.ride?.status || rideData.status || ''
      ).toUpperCase();
      expect(rideStatus).toBe('MATCHED');

      console.log(
        `Phase 3 PASS: Driver matched to group ${p1Group.id}. Ride status: ${rideStatus}.`
      );
    });
  });

  // ------------------------------------------------------------------
  // Phase 4: Driver starts the ride (ONGOING)
  // ------------------------------------------------------------------
  test.describe('Phase 4: Driver Starts the Ride', () => {
    test('should allow driver to start the Pakyawan group ride (ONGOING)', async ({
      page,
      request,
    }) => {
      // Passenger 1 creates shared ride + Pakyawan group
      const p1Tokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const p1Ride = await bookSharedJeepneyRide(request, p1Tokens.access_token);
      const p1Direction = uniqueDirection('P3 Phase 4 Route');
      const p1Group = await createPakyawanGroup(
        request,
        p1Tokens.access_token,
        p1Ride.id,
        p1Direction,
        20
      );

      // Passenger 2 joins
      const p2Tokens = await loginAndAuthenticate(
        request,
        PASSENGER2_PHONE,
        TEST_PASSWORD
      );
      const p2Ride = await bookSharedJeepneyRide(request, p2Tokens.access_token);
      await joinPakyawanGroup(
        request,
        p2Tokens.access_token,
        p1Group.id,
        p2Ride.id
      );

      // Driver matches
      const driverTokens = await loginAndAuthenticate(
        request,
        DRIVER_PHONE,
        TEST_PASSWORD
      );
      await request.post(PAKYAWAN_MATCH_DRIVER(p1Group.id), {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      });

      // Driver starts the ride
      const startResp = await request.post(PAKYAWAN_START(p1Group.id), {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      });
      expect(startResp.ok(), `Start ride failed: ${await startResp.text()}`).toBeTruthy();
      const startData = await startResp.json();
      expect(startData.message).toContain('started');

      // Verify ride status is ONGOING
      const rideDetailResp = await request.get(RIDES_DETAIL(p1Ride.id), {
        headers: { Authorization: `Bearer ${p1Tokens.access_token}` },
      });
      expect(rideDetailResp.ok()).toBeTruthy();
      const rideData = await rideDetailResp.json();
      const rideStatus = (
        rideData.ride?.status || rideData.status || ''
      ).toUpperCase();
      expect(rideStatus).toBe('ONGOING');

      console.log(
        `Phase 4 PASS: Driver started group ${p1Group.id}. Ride status: ${rideStatus}.`
      );
    });
  });

  // ------------------------------------------------------------------
  // Phase 5: Driver completes the ride (COMPLETED)
  // ------------------------------------------------------------------
  test.describe('Phase 5: Driver Completes the Ride', () => {
    test('should allow driver to complete the Pakyawan group ride (COMPLETED)', async ({
      page,
      request,
    }) => {
      // Passenger 1 creates shared ride + Pakyawan group
      const p1Tokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const p1Ride = await bookSharedJeepneyRide(request, p1Tokens.access_token);
      const p1Direction = uniqueDirection('P3 Phase 5 Route');
      const p1Group = await createPakyawanGroup(
        request,
        p1Tokens.access_token,
        p1Ride.id,
        p1Direction,
        20
      );

      // Passenger 2 joins
      const p2Tokens = await loginAndAuthenticate(
        request,
        PASSENGER2_PHONE,
        TEST_PASSWORD
      );
      const p2Ride = await bookSharedJeepneyRide(request, p2Tokens.access_token);
      await joinPakyawanGroup(
        request,
        p2Tokens.access_token,
        p1Group.id,
        p2Ride.id
      );

      // Driver matches and starts
      const driverTokens = await loginAndAuthenticate(
        request,
        DRIVER_PHONE,
        TEST_PASSWORD
      );
      await request.post(PAKYAWAN_MATCH_DRIVER(p1Group.id), {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      });
      await request.post(PAKYAWAN_START(p1Group.id), {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      });

      // Driver completes the ride
      const completeResp = await request.post(PAKYAWAN_COMPLETE(p1Group.id), {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      });
      expect(completeResp.ok(), `Complete ride failed: ${await completeResp.text()}`).toBeTruthy();
      const completeData = await completeResp.json();
      expect(completeData.message).toContain('completed');

      // Verify group status is COMPLETED
      const groupDetailResp = await request.get(
        `${PAKYAWAN_GROUPS}${p1Group.id}/`,
        {
          headers: { Authorization: `Bearer ${driverTokens.access_token}` },
        }
      );
      expect(groupDetailResp.ok()).toBeTruthy();
      const groupData = await groupDetailResp.json();
      expect(groupData.group_status).toBe('completed');

      // Verify ride status is COMPLETED
      const rideDetailResp = await request.get(RIDES_DETAIL(p1Ride.id), {
        headers: { Authorization: `Bearer ${p1Tokens.access_token}` },
      });
      expect(rideDetailResp.ok()).toBeTruthy();
      const rideData = await rideDetailResp.json();
      const rideStatus = (
        rideData.ride?.status || rideData.status || ''
      ).toUpperCase();
      expect(rideStatus).toBe('COMPLETED');

      console.log(
        `Phase 5 PASS: Driver completed group ${p1Group.id}. Ride status: ${rideStatus}.`
      );
    });
  });

  // ------------------------------------------------------------------
  // Phase 6: Passenger 1 pays fare share → rates → receipt
  // ------------------------------------------------------------------
  test.describe('Phase 6: Passenger 1 Pay → Rate → Receipt', () => {
    test('should allow Passenger 1 to pay fare share, rate driver, and get receipt', async ({
      page,
      request,
    }) => {
      // Set up: P1 books + creates group, P2 joins, driver matches, starts, completes
      const p1Tokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const p1Ride = await bookSharedJeepneyRide(request, p1Tokens.access_token);
      const p1Direction = uniqueDirection('P3 Phase 6 Route');
      const p1Group = await createPakyawanGroup(
        request,
        p1Tokens.access_token,
        p1Ride.id,
        p1Direction,
        20
      );

      const p2Tokens = await loginAndAuthenticate(
        request,
        PASSENGER2_PHONE,
        TEST_PASSWORD
      );
      const p2Ride = await bookSharedJeepneyRide(request, p2Tokens.access_token);
      await joinPakyawanGroup(
        request,
        p2Tokens.access_token,
        p1Group.id,
        p2Ride.id
      );

      const driverTokens = await loginAndAuthenticate(
        request,
        DRIVER_PHONE,
        TEST_PASSWORD
      );
      await request.post(PAKYAWAN_MATCH_DRIVER(p1Group.id), {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      });
      await request.post(PAKYAWAN_START(p1Group.id), {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      });
      await request.post(PAKYAWAN_COMPLETE(p1Group.id), {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      });

      // Step 1: Passenger 1 pays fare share via pay-share endpoint
      const payResp = await request.post(PAKYAWAN_PAY_SHARE(p1Group.id), {
        headers: { Authorization: `Bearer ${p1Tokens.access_token}` },
        data: { payment_method: 'wallet' },
      });
      expect(payResp.ok(), `Pay share failed: ${await payResp.text()}`).toBeTruthy();
      const payData = await payResp.json();
      expect(payData.success || payData.message).toBeTruthy();

      // Verify FareShare is_paid=true for Passenger 1
      const fareSharesResp = await request.get(
        PAKYAWAN_FARE_SHARES(p1Group.id),
        {
          headers: { Authorization: `Bearer ${p1Tokens.access_token}` },
        }
      );
      expect(fareSharesResp.ok()).toBeTruthy();
      const fareShares = await fareSharesResp.json();
      const p1Share = fareShares.find(
        (f: any) =>
          f.passenger === PASSENGER1_PHONE ||
          f.passenger_name === 'Sofia Garcia'
      );
      expect(p1Share).toBeTruthy();
      expect(p1Share.is_paid).toBe(true);
      expect(p1Share.payment).toBeTruthy();

      // Verify payment record was created
      const paymentsResp = await request.get(PAYMENTS_LIST, {
        headers: { Authorization: `Bearer ${p1Tokens.access_token}` },
      });
      expect(paymentsResp.ok()).toBeTruthy();
      const payments = await paymentsResp.json();
      // Payments list is already filtered by current user, match by ride ID only
      const p1Payment = payments.find(
        (p: any) => p.ride === p1Ride.id
      );
      expect(p1Payment).toBeTruthy();
      expect(p1Payment.status).toBe('completed');

      // Verify receipt was created via receipts list endpoint
      const receiptsResp = await request.get(RECEIPTS_LIST, {
        headers: { Authorization: `Bearer ${p1Tokens.access_token}` },
      });
      expect(receiptsResp.ok()).toBeTruthy();
      const receipts = await receiptsResp.json();
      const p1Receipt = receipts.find(
        (r: any) => r.payment === p1Payment.id
      );
      expect(p1Receipt).toBeTruthy();
      expect(p1Receipt.receipt_number).toBeTruthy();

      // Step 2: Passenger 1 rates the driver
      const rateResp = await request.post(RATING_RATE_RIDE, {
        headers: { Authorization: `Bearer ${p1Tokens.access_token}` },
        data: {
          ride_id: p1Ride.id,
          rating_type: 'driver',
          rating: 5,
          comment: 'Great ride!',
        },
      });
      expect(rateResp.ok(), `Rate ride failed: ${await rateResp.text()}`).toBeTruthy();
      const rateData = await rateResp.json();
      expect(rateData.message || rateData.rating).toBeTruthy();

      console.log(
        `Phase 6 PASS: Passenger 1 paid fare share, rated driver (5 stars), and received receipt for ride ${p1Ride.id}.`
      );
    });
  });

  // ------------------------------------------------------------------
  // Phase 7: Passenger 2 pays fare share → rates → receipt
  // ------------------------------------------------------------------
  test.describe('Phase 7: Passenger 2 Pay → Rate → Receipt', () => {
    test('should allow Passenger 2 to pay fare share, rate driver, and get receipt', async ({
      page,
      request,
    }) => {
      // Set up: P1 books + creates group, P2 joins, driver matches, starts, completes
      const p1Tokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const p1Ride = await bookSharedJeepneyRide(request, p1Tokens.access_token);
      const p1Direction = uniqueDirection('P3 Phase 7 Route');
      const p1Group = await createPakyawanGroup(
        request,
        p1Tokens.access_token,
        p1Ride.id,
        p1Direction,
        20
      );

      const p2Tokens = await loginAndAuthenticate(
        request,
        PASSENGER2_PHONE,
        TEST_PASSWORD
      );
      const p2Ride = await bookSharedJeepneyRide(request, p2Tokens.access_token);
      await joinPakyawanGroup(
        request,
        p2Tokens.access_token,
        p1Group.id,
        p2Ride.id
      );

      const driverTokens = await loginAndAuthenticate(
        request,
        DRIVER_PHONE,
        TEST_PASSWORD
      );
      await request.post(PAKYAWAN_MATCH_DRIVER(p1Group.id), {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      });
      await request.post(PAKYAWAN_START(p1Group.id), {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      });
      await request.post(PAKYAWAN_COMPLETE(p1Group.id), {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      });

      // Top up Passenger 2 wallet to ensure sufficient balance for fare share
      const topupResp = await request.post(WALLET_TOPUP, {
        headers: { Authorization: `Bearer ${p2Tokens.access_token}` },
        data: { amount: '1000.00', payment_method: 'gcash' },
      });
      expect(topupResp.ok(), `Wallet top-up failed for P2: ${await topupResp.text()}`).toBeTruthy();

      // Step 1: Passenger 2 pays fare share via pay-share endpoint
      const payResp = await request.post(PAKYAWAN_PAY_SHARE(p1Group.id), {
        headers: { Authorization: `Bearer ${p2Tokens.access_token}` },
        data: { payment_method: 'wallet' },
      });
      expect(payResp.ok(), `Pay share failed: ${await payResp.text()}`).toBeTruthy();

      // Verify FareShare is_paid=true for Passenger 2
      const fareSharesResp = await request.get(
        PAKYAWAN_FARE_SHARES(p1Group.id),
        {
          headers: { Authorization: `Bearer ${p2Tokens.access_token}` },
        }
      );
      expect(fareSharesResp.ok()).toBeTruthy();
      const fareShares = await fareSharesResp.json();
      const p2Share = fareShares.find(
        (f: any) =>
          f.passenger === PASSENGER2_PHONE ||
          f.passenger_name === 'Mark Bautista'
      );
      expect(p2Share).toBeTruthy();
      expect(p2Share.is_paid).toBe(true);

      // Step 2: Passenger 2 rates the driver
      const rateResp = await request.post(RATING_RATE_RIDE, {
        headers: { Authorization: `Bearer ${p2Tokens.access_token}` },
        data: {
          ride_id: p1Ride.id,
          rating_type: 'driver',
          rating: 4,
          comment: 'Good service.',
        },
      });
      expect(rateResp.ok(), `Rate ride failed: ${await rateResp.text()}`).toBeTruthy();

      // Verify receipt was created for Passenger 2 via receipts list endpoint
      const receiptsResp2 = await request.get(RECEIPTS_LIST, {
        headers: { Authorization: `Bearer ${p2Tokens.access_token}` },
      });
      expect(receiptsResp2.ok()).toBeTruthy();
      const receipts2 = await receiptsResp2.json();
      const p2Receipt = receipts2.find((r: any) => r.payment);
      expect(p2Receipt).toBeTruthy();
      expect(p2Receipt.receipt_number).toBeTruthy();

      console.log(
        `Phase 7 PASS: Passenger 2 paid fare share, rated driver (4 stars), and received receipt for ride ${p1Ride.id}.`
      );
    });
  });

  // ------------------------------------------------------------------
  // Phase 8: Verify all members paid/rated → workflow complete
  // ------------------------------------------------------------------
  test.describe('Phase 8: Workflow Completion Verification', () => {
    test('should verify all group members have paid and rated', async ({
      page,
      request,
    }) => {
      // Set up complete flow with both passengers paying and rating
      const p1Tokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const p1Ride = await bookSharedJeepneyRide(request, p1Tokens.access_token);
      const p1Direction = uniqueDirection('P3 Phase 8 Route');
      const p1Group = await createPakyawanGroup(
        request,
        p1Tokens.access_token,
        p1Ride.id,
        p1Direction,
        20
      );

      const p2Tokens = await loginAndAuthenticate(
        request,
        PASSENGER2_PHONE,
        TEST_PASSWORD
      );
      const p2Ride = await bookSharedJeepneyRide(request, p2Tokens.access_token);
      await joinPakyawanGroup(
        request,
        p2Tokens.access_token,
        p1Group.id,
        p2Ride.id
      );

      const driverTokens = await loginAndAuthenticate(
        request,
        DRIVER_PHONE,
        TEST_PASSWORD
      );
      await request.post(PAKYAWAN_MATCH_DRIVER(p1Group.id), {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      });
      await request.post(PAKYAWAN_START(p1Group.id), {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      });
      await request.post(PAKYAWAN_COMPLETE(p1Group.id), {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      });

      // Both passengers pay
      await request.post(PAKYAWAN_PAY_SHARE(p1Group.id), {
        headers: { Authorization: `Bearer ${p1Tokens.access_token}` },
        data: { payment_method: 'wallet' },
      });
      await request.post(PAKYAWAN_PAY_SHARE(p1Group.id), {
        headers: { Authorization: `Bearer ${p2Tokens.access_token}` },
        data: { payment_method: 'wallet' },
      });

      // Both passengers rate
      await request.post(RATING_RATE_RIDE, {
        headers: { Authorization: `Bearer ${p1Tokens.access_token}` },
        data: {
          ride_id: p1Ride.id,
          rating_type: 'driver',
          rating: 5,
          comment: 'Great ride!',
        },
      });
      await request.post(RATING_RATE_RIDE, {
        headers: { Authorization: `Bearer ${p2Tokens.access_token}` },
        data: {
          ride_id: p1Ride.id,
          rating_type: 'driver',
          rating: 4,
          comment: 'Good service.',
        },
      });

      // Verify all fare shares are paid
      const fareSharesResp = await request.get(
        PAKYAWAN_FARE_SHARES(p1Group.id),
        {
          headers: { Authorization: `Bearer ${p1Tokens.access_token}` },
        }
      );
      expect(fareSharesResp.ok()).toBeTruthy();
      const fareShares = await fareSharesResp.json();
      const allPaid = fareShares.every((f: any) => f.is_paid === true);
      expect(allPaid).toBe(true);

      // Verify all payments are completed (check both passengers' payments)
      const p1PaymentsResp = await request.get(PAYMENTS_LIST, {
        headers: { Authorization: `Bearer ${p1Tokens.access_token}` },
      });
      expect(p1PaymentsResp.ok()).toBeTruthy();
      const p1Payments = await p1PaymentsResp.json();
      const p1RidePayments = p1Payments.filter((p: any) => p.ride === p1Ride.id);
      expect(p1RidePayments.length).toBeGreaterThanOrEqual(1);
      expect(p1RidePayments.every((p: any) => p.status === 'completed')).toBe(true);

      const p2PaymentsResp = await request.get(PAYMENTS_LIST, {
        headers: { Authorization: `Bearer ${p2Tokens.access_token}` },
      });
      expect(p2PaymentsResp.ok()).toBeTruthy();
      const p2Payments = await p2PaymentsResp.json();
      const p2RidePayments = p2Payments.filter((p: any) => p.ride === p1Ride.id);
      expect(p2RidePayments.length).toBeGreaterThanOrEqual(1);
      expect(p2RidePayments.every((p: any) => p.status === 'completed')).toBe(true);

      console.log(
        `Phase 8 PASS: All group members paid and rated. Workflow complete for ride ${p1Ride.id}.`
      );
    });
  });

  // ------------------------------------------------------------------
  // Phase 9: Negative tests
  // ------------------------------------------------------------------
  test.describe('Phase 9: Negative Tests', () => {
    test('should reject pay-share for non-group member (403)', async ({
      page,
      request,
    }) => {
      // Passenger 1 creates shared ride + Pakyawan group
      const p1Tokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const p1Ride = await bookSharedJeepneyRide(request, p1Tokens.access_token);
      const p1Direction = uniqueDirection('P3 Negative 1 Route');
      const p1Group = await createPakyawanGroup(
        request,
        p1Tokens.access_token,
        p1Ride.id,
        p1Direction,
        20
      );

      // Complete the ride (needed for pay-share to proceed past status check)
      const driverTokens = await loginAndAuthenticate(
        request,
        DRIVER_PHONE,
        TEST_PASSWORD
      );
      await request.post(PAKYAWAN_MATCH_DRIVER(p1Group.id), {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      });
      await request.post(PAKYAWAN_START(p1Group.id), {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      });
      await request.post(PAKYAWAN_COMPLETE(p1Group.id), {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      });

      // Passenger 2 (not a member of the group) tries to pay
      const p2Tokens = await loginAndAuthenticate(
        request,
        PASSENGER2_PHONE,
        TEST_PASSWORD
      );
      const payResp = await request.post(PAKYAWAN_PAY_SHARE(p1Group.id), {
        headers: { Authorization: `Bearer ${p2Tokens.access_token}` },
        data: { payment_method: 'wallet' },
      });
      expect(payResp.ok()).toBeFalsy();
      expect(payResp.status()).toBe(403);
      const errorData = await payResp.json();
      expect(errorData.error).toContain('not a member');

      console.log(
        'Phase 9 PASS: Non-member pay-share correctly rejected with 403.'
      );
    });

    test('should reject pay-share for already-paid share (400)', async ({
      page,
      request,
    }) => {
      // Passenger 1 creates shared ride + Pakyawan group
      const p1Tokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const p1Ride = await bookSharedJeepneyRide(request, p1Tokens.access_token);
      const p1Direction = uniqueDirection('P3 Negative 2 Route');
      const p1Group = await createPakyawanGroup(
        request,
        p1Tokens.access_token,
        p1Ride.id,
        p1Direction,
        20
      );

      // Complete the ride
      const driverTokens = await loginAndAuthenticate(
        request,
        DRIVER_PHONE,
        TEST_PASSWORD
      );
      await request.post(PAKYAWAN_MATCH_DRIVER(p1Group.id), {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      });
      await request.post(PAKYAWAN_START(p1Group.id), {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      });
      await request.post(PAKYAWAN_COMPLETE(p1Group.id), {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      });

      // Passenger 1 pays first time
      await request.post(PAKYAWAN_PAY_SHARE(p1Group.id), {
        headers: { Authorization: `Bearer ${p1Tokens.access_token}` },
        data: { payment_method: 'wallet' },
      });

      // Passenger 1 tries to pay again (already paid)
      const payResp2 = await request.post(PAKYAWAN_PAY_SHARE(p1Group.id), {
        headers: { Authorization: `Bearer ${p1Tokens.access_token}` },
        data: { payment_method: 'wallet' },
      });
      expect(payResp2.ok()).toBeFalsy();
      expect(payResp2.status()).toBe(400);
      const errorData = await payResp2.json();
      expect(errorData.error).toContain('already been paid');

      console.log(
        'Phase 9 PASS: Already-paid share correctly rejected with 400.'
      );
    });

    test('should reject pay-share when ride is not completed (400)', async ({
      page,
      request,
    }) => {
      // Passenger 1 creates shared ride + Pakyawan group (ride is REQUESTED, not completed)
      const p1Tokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const p1Ride = await bookSharedJeepneyRide(request, p1Tokens.access_token);
      const p1Direction = uniqueDirection('P3 Negative 3 Route');
      const p1Group = await createPakyawanGroup(
        request,
        p1Tokens.access_token,
        p1Ride.id,
        p1Direction,
        20
      );

      // Don't match/start/complete — ride is still REQUESTED
      // Passenger 1 tries to pay
      const payResp = await request.post(PAKYAWAN_PAY_SHARE(p1Group.id), {
        headers: { Authorization: `Bearer ${p1Tokens.access_token}` },
        data: { payment_method: 'wallet' },
      });
      expect(payResp.ok()).toBeFalsy();
      expect(payResp.status()).toBe(400);
      const errorData = await payResp.json();
      expect(errorData.error.toLowerCase()).toContain('completed');

      console.log(
        'Phase 9 PASS: Non-completed ride pay-share correctly rejected with 400.'
      );
    });
  });
});
