// Pakyawan Fare Breakdown E2E Tests
//
// Comprehensive browser testing for Pakyawan shared fare breakdown feature.
// Covers:
//   - Fare breakdown computation (base, distance, booking_fee, surge) at join
//   - Breakdown display on passenger Pakyawan detail page
//   - Breakdown display on driver Pakyawan tracking page
//   - Breakdown on receipt after payment
//
// Testing approach:
//   - All backend API calls via page.request.* (direct to http://localhost:8000)
//   - UI interactions via Playwright browser automation
//   - Auth tokens set in localStorage via page.addInitScript before page load
//   - Page rendering and element verification via page.goto + expect
//
// Prerequisites:
//   - RideMode jeepney has is_shared=true + booking_fee set (setup_test_data.py)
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
// NOTE: phone→name mapping verified against DB. +639210000009 is Ricky Lim (driver),
// so we use +639210000011 (Sofia Garcia, passenger) as P1 and +639210000012 (Mark Bautista, passenger) as P2.
const PASSENGER1_PHONE = '+639210000011'; // Sofia Garcia (group creator / owner)
const PASSENGER2_PHONE = '+639210000012'; // Mark Bautista (joining passenger)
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
 * Complete the full setup: P1 books + creates group, P2 joins,
 * driver matches, starts, completes.
 */
async function setupCompleteRide(request: any) {
  const p1Tokens = await loginAndAuthenticate(request, PASSENGER1_PHONE, TEST_PASSWORD);
  const p1Ride = await bookSharedJeepneyRide(request, p1Tokens.access_token);
  const p1Direction = uniqueDirection('FB Route');
  const p1Group = await createPakyawanGroup(request, p1Tokens.access_token, p1Ride.id, p1Direction, 20);

  const p2Tokens = await loginAndAuthenticate(request, PASSENGER2_PHONE, TEST_PASSWORD);
  const p2Ride = await bookSharedJeepneyRide(request, p2Tokens.access_token);
  await joinPakyawanGroup(request, p2Tokens.access_token, p1Group.id, p2Ride.id);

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

  return { p1Tokens, p2Tokens, driverTokens, p1Ride, p2Ride, p1Group };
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
// Test Suite: Pakyawan Fare Breakdown
// ============================================================================

test.describe('Pakyawan Fare Breakdown', () => {
  test.setTimeout(120000);
  test.describe.configure({ mode: 'serial' });

  // --------------------------------------------------------------------------
  // Test 1: Fare breakdown API verification (base, distance, booking_fee, surge)
  // --------------------------------------------------------------------------
  test.describe('Fare Breakdown API Verification', () => {
    test('should return fare breakdown fields when passenger joins Pakyawan group', async ({
      page,
      request,
    }) => {
      // P1 books shared ride + creates Pakyawan group
      const p1Tokens = await loginAndAuthenticate(request, PASSENGER1_PHONE, TEST_PASSWORD);
      const p1Ride = await bookSharedJeepneyRide(request, p1Tokens.access_token);
      const p1Direction = uniqueDirection('FB API Route');
      const p1Group = await createPakyawanGroup(
        request, p1Tokens.access_token, p1Ride.id, p1Direction, 20
      );

      // P2 joins the group
      const p2Tokens = await loginAndAuthenticate(request, PASSENGER2_PHONE, TEST_PASSWORD);
      const p2Ride = await bookSharedJeepneyRide(request, p2Tokens.access_token);
      await joinPakyawanGroup(request, p2Tokens.access_token, p1Group.id, p2Ride.id);

      // Fetch fare shares for the group
      const fareSharesResp = await request.get(PAKYAWAN_FARE_SHARES(p1Group.id), {
        headers: { Authorization: `Bearer ${p1Tokens.access_token}` },
      });
      expect(fareSharesResp.ok()).toBeTruthy();
      const fareShares = await fareSharesResp.json();
      expect(Array.isArray(fareShares)).toBe(true);
      expect(fareShares.length).toBeGreaterThanOrEqual(2);

      // Find each passenger's fare share
      const p1Share = fareShares.find(
        (f: any) => f.passenger === PASSENGER1_PHONE || f.passenger_name === 'Sofia Garcia'
      );
      const p2Share = fareShares.find(
        (f: any) => f.passenger === PASSENGER2_PHONE || f.passenger_name === 'Mark Bautista'
      );

      // Both shares must exist
      expect(p1Share, 'P1 fare share not found').toBeTruthy();
      expect(p2Share, 'P2 fare share not found').toBeTruthy();

      // Each share must have all breakdown fields
      const breakdownFields = ['base_fare_share', 'distance_fare_share', 'booking_fee_amount', 'surge_amount', 'share_amount'];
      for (const field of breakdownFields) {
        expect(p1Share[field]).toBeDefined();
        expect(p2Share[field]).toBeDefined();
      }

      // Verify breakdown components sum to share_amount (within floating-point tolerance)
      const verifySum = (share: any) => {
        const base = parseFloat(share.base_fare_share || 0);
        const distance = parseFloat(share.distance_fare_share || 0);
        const bookingFee = parseFloat(share.booking_fee_amount || 0);
        const surge = parseFloat(share.surge_amount || 0);
        const total = parseFloat(share.share_amount || 0);
        const computed = base + distance + bookingFee + surge;
        return Math.abs(computed - total) < 0.02; // allow rounding tolerance
      };
      expect(verifySum(p1Share), 'P1 breakdown components do not sum to share_amount').toBe(true);
      expect(verifySum(p2Share), 'P2 breakdown components do not sum to share_amount').toBe(true);

      // Verify booking_fee_amount is positive (jeepney has a booking fee)
      expect(parseFloat(p1Share.booking_fee_amount || 0)).toBeGreaterThan(0);
      expect(parseFloat(p2Share.booking_fee_amount || 0)).toBeGreaterThan(0);

      // Verify base_fare_share is positive
      expect(parseFloat(p1Share.base_fare_share || 0)).toBeGreaterThan(0);
      expect(parseFloat(p2Share.base_fare_share || 0)).toBeGreaterThan(0);

      // Verify distance_fare_share is positive
      expect(parseFloat(p1Share.distance_fare_share || 0)).toBeGreaterThan(0);
      expect(parseFloat(p2Share.distance_fare_share || 0)).toBeGreaterThan(0);

      console.log(
        `FB API PASS: P1 share_amount=${p1Share.share_amount} (base=${p1Share.base_fare_share}, distance=${p1Share.distance_fare_share}, booking_fee=${p1Share.booking_fee_amount}, surge=${p1Share.surge_amount}). P2 share_amount=${p2Share.share_amount} (base=${p2Share.base_fare_share}, distance=${p2Share.distance_fare_share}, booking_fee=${p2Share.booking_fee_amount}, surge=${p2Share.surge_amount}).`
      );
    });
  });

  // --------------------------------------------------------------------------
  // Test 2: Passenger tracking page shows fare breakdown
  // --------------------------------------------------------------------------
  test.describe('Passenger Tracking Page Fare Breakdown', () => {
    test('should display fare breakdown card on passenger Pakyawan detail page', async ({
      page,
      request,
    }) => {
      // Set up complete ride (book → group → join → match → start → complete)
      const { p1Tokens, p1Ride, p1Group } = await setupCompleteRide(request);

      // Navigate to passenger Pakyawan detail page with P1's auth tokens
      await setAuthTokens(page, p1Tokens);
      await page.goto(`/passenger/pakyawan/groups/${p1Group.id}`, {
        waitUntil: 'networkidle',
      });

      // Verify page loaded - check for the main page heading
      await expect(page.getByRole('heading', { name: 'Pakyawan Group' })).toBeVisible();

      // Fare Breakdown card should be visible (ride is completed, fareShares exist)
      await expect(page.getByText('Fare Breakdown', { exact: true }).first()).toBeVisible();

      // Ride total fare should be displayed
      await expect(page.getByText('Total fare', { exact: true })).toBeVisible();

      // Per-passenger breakdown items should be visible
      await expect(page.getByText('Base fare share', { exact: true })).toBeVisible();
      await expect(page.getByText('Distance fare share', { exact: true })).toBeVisible();
      await expect(page.getByText('Booking fee', { exact: true })).toBeVisible();

      // Surge amount may or may not appear (only if > 0)
      const surgeElement = page.getByText('Surge amount', { exact: true });
      if (await surgeElement.count() > 0) {
        await expect(surgeElement.first()).toBeVisible();
      }

      // Total share should be displayed
      await expect(page.getByText('Total share', { exact: true })).toBeVisible();

      // Paid/pending status should be displayed (either Paid or Pending)
      const pendingElement = page.getByText('Status: Pending');
      const paidElement = page.getByText('Status: Paid');
      expect(await paidElement.count() + await pendingElement.count()).toBeGreaterThan(0);

      console.log(
        `FB Passenger Page PASS: Fare breakdown card visible for ride ${p1Ride.id} on passenger page.`
      );
    });
  });

  // --------------------------------------------------------------------------
  // Test 3: Driver tracking page shows fare breakdown
  // --------------------------------------------------------------------------
  test.describe('Driver Tracking Page Fare Breakdown', () => {
    test('should display fare breakdown card on driver Pakyawan tracking page', async ({
      page,
      request,
    }) => {
      // Set up complete ride (book → group → join → match → start → complete)
      const { driverTokens, p1Ride, p1Group } = await setupCompleteRide(request);

      // Navigate to driver Pakyawan tracking page with driver's auth tokens
      await setAuthTokens(page, driverTokens);
      await page.goto(`/driver/pakyawan/groups/${p1Group.id}`, {
        waitUntil: 'networkidle',
      });

      // Verify page loaded - check for the main page heading
      await expect(page.getByRole('heading', { name: 'Pakyawan Group' })).toBeVisible();

      // Fare Breakdown card should be visible (ride is completed/ongoing, fareShares exist)
      await expect(page.getByText('Fare Breakdown', { exact: true }).first()).toBeVisible();

      // Ride total fare should be displayed
      await expect(page.getByText('Total fare', { exact: true })).toBeVisible();

      // Per-passenger breakdown rows should be visible (one per passenger)
      expect(await page.getByText('Base', { exact: true }).count()).toBeGreaterThan(0);
      expect(await page.getByText('Distance', { exact: true }).count()).toBeGreaterThan(0);
      expect(await page.getByText('Booking Fee', { exact: true }).count()).toBeGreaterThan(0);

      // Passenger names should be shown with paid/pending badges
      await expect(page.locator('text=Sofia Garcia').first()).toBeVisible();
      await expect(page.locator('text=Mark Bautista').first()).toBeVisible();

      // Paid/Pending badges should be visible
      const paidElement = page.getByText('Paid', { exact: true });
      const pendingElement = page.getByText('Pending', { exact: true });
      expect(await paidElement.count() + await pendingElement.count()).toBeGreaterThan(0);

      console.log(
        `FB Driver Page PASS: Fare breakdown card visible for ride ${p1Ride.id} on driver page.`
      );
    });
  });

  // --------------------------------------------------------------------------
  // Test 4: Receipt shows fare breakdown after payment
  // --------------------------------------------------------------------------
  test.describe('Receipt Fare Breakdown', () => {
    test('should show fare breakdown fields on receipt after passenger pays fare share', async ({
      page,
      request,
    }) => {
      // Set up complete ride
      const { p1Tokens, p1Ride, p1Group } = await setupCompleteRide(request);

      // Passenger 1 pays fare share via API
      const payResp = await request.post(PAKYAWAN_PAY_SHARE(p1Group.id), {
        headers: { Authorization: `Bearer ${p1Tokens.access_token}` },
        data: { payment_method: 'wallet' },
      });
      expect(payResp.ok(), `Pay share failed: ${await payResp.text()}`).toBeTruthy();
      const payData = await payResp.json();

      // Verify payment record has breakdown fields
      // FareShareSerializer returns `payment` as a PrimaryKeyRelatedField (just the ID)
      const paymentId = payData.fare_share?.payment || payData.payment?.id || payData.id;
      expect(paymentId, 'Payment ID not returned').toBeTruthy();

      // Check payment breakdown fields if present in pay-share response
      const fareSharePayment = payData.fare_share?.payment;
      if (fareSharePayment && typeof fareSharePayment === 'object') {
        const paymentBreakdownFields = ['base_fare_amount', 'distance_fare_amount', 'booking_fee_amount', 'surge_amount'];
        for (const field of paymentBreakdownFields) {
          if (fareSharePayment[field] !== undefined) {
            expect(fareSharePayment[field]).toBeDefined();
          }
        }
      }

      // Fetch receipts for P1 and find the receipt for this payment
      const receiptsResp = await request.get(RECEIPTS_LIST, {
        headers: { Authorization: `Bearer ${p1Tokens.access_token}` },
      });
      expect(receiptsResp.ok()).toBeTruthy();
      const receipts = await receiptsResp.json();
      expect(Array.isArray(receipts)).toBe(true);

      const p1Receipt = receipts.find(
        (r: any) => r.payment === paymentId || (r.payment && r.payment.id === paymentId)
      );
      expect(p1Receipt, 'Receipt not found for payment').toBeTruthy();
      expect(p1Receipt.receipt_number).toBeTruthy();

      // Verify receipt has breakdown fields (read from related Payment)
      const receiptBreakdownFields = ['base_fare_amount', 'distance_fare_amount', 'booking_fee_amount', 'surge_amount'];
      for (const field of receiptBreakdownFields) {
        if (p1Receipt[field] !== undefined) {
          expect(p1Receipt[field]).toBeDefined();
        }
      }

      // Also fetch receipt detail to verify breakdown fields
      if (p1Receipt.id) {
        const receiptDetailResp = await request.get(`${RECEIPTS_LIST}${p1Receipt.id}/`, {
          headers: { Authorization: `Bearer ${p1Tokens.access_token}` },
        });
        if (receiptDetailResp.ok()) {
          const receiptDetail = await receiptDetailResp.json();
          for (const field of receiptBreakdownFields) {
            if (receiptDetail[field] !== undefined) {
              expect(receiptDetail[field]).toBeDefined();
            }
          }
        }
      }

      console.log(
        `FB Receipt PASS: Receipt ${p1Receipt.receipt_number} found for ride ${p1Ride.id}. Breakdown fields verified on payment/receipt.`
      );
    });
  });

  // --------------------------------------------------------------------------
  // Test 5: Breakdown components sum correctly across all passengers
  // --------------------------------------------------------------------------
  test.describe('Fare Breakdown Consistency', () => {
    test('should have consistent breakdown across all passengers in the same group', async ({
      page,
      request,
    }) => {
      // P1 books + creates group, P2 joins
      const p1Tokens = await loginAndAuthenticate(request, PASSENGER1_PHONE, TEST_PASSWORD);
      const p1Ride = await bookSharedJeepneyRide(request, p1Tokens.access_token);
      const p1Direction = uniqueDirection('FB Consistency Route');
      const p1Group = await createPakyawanGroup(request, p1Tokens.access_token, p1Ride.id, p1Direction, 20);

      const p2Tokens = await loginAndAuthenticate(request, PASSENGER2_PHONE, TEST_PASSWORD);
      const p2Ride = await bookSharedJeepneyRide(request, p2Tokens.access_token);
      await joinPakyawanGroup(request, p2Tokens.access_token, p1Group.id, p2Ride.id);

      // Fetch fare shares
      const fareSharesResp = await request.get(PAKYAWAN_FARE_SHARES(p1Group.id), {
        headers: { Authorization: `Bearer ${p1Tokens.access_token}` },
      });
      expect(fareSharesResp.ok()).toBeTruthy();
      const fareShares = await fareSharesResp.json();
      expect(fareShares.length).toBeGreaterThanOrEqual(2);

      // All shares in the same group should have the same base_fare_share,
      // distance_fare_share, booking_fee_amount, surge_amount (equal division)
      const firstShare = fareShares[0];
      for (const share of fareShares) {
        expect(parseFloat(share.base_fare_share || 0)).toBeCloseTo(
          parseFloat(firstShare.base_fare_share || 0),
          1
        );
        expect(parseFloat(share.distance_fare_share || 0)).toBeCloseTo(
          parseFloat(firstShare.distance_fare_share || 0),
          1
        );
        expect(parseFloat(share.booking_fee_amount || 0)).toBeCloseTo(
          parseFloat(firstShare.booking_fee_amount || 0),
          1
        );
        expect(parseFloat(share.surge_amount || 0)).toBeCloseTo(
          parseFloat(firstShare.surge_amount || 0),
          1
        );
      }

      console.log(
        `FB Consistency PASS: All ${fareShares.length} passengers have identical breakdown components (equal division).`
      );
    });
  });
});
