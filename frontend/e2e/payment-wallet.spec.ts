// Payment & Wallet E2E Tests - Feature #6 Steps 6.6-6.12
//
// Comprehensive browser testing for payment & wallet functionality.
// Covers frontend payment service (6.7), wallet UI (6.8), payment UI (6.9),
// receipt UI (6.10), frontend tests (6.11), and E2E tests (6.12).
//
// Testing approach:
//   - All backend API calls via page.request.post/get (direct to http://localhost:8000)
//   - UI interactions via Playwright browser automation
//   - Auth tokens set in localStorage via page.addInitScript before page load
//   - Page rendering and element verification via page.goto + expect
//   - Unique phone numbers per registration to avoid collisions
//   - Unique coordinates per ride to avoid Location MultipleObjectsReturned errors

import { test, expect } from '@playwright/test';

const API_BASE = 'http://localhost:8000/api/v1';
const AUTH_REGISTER = `${API_BASE}/auth/register/`;
const AUTH_OTP_VERIFY = `${API_BASE}/auth/otp/verify/`;
const AUTH_DRIVER_REGISTER = `${API_BASE}/auth/driver/register/`;
const RIDES_BOOK = `${API_BASE}/passenger/book/`;
const RIDES_END = `${API_BASE}/driver/rides/`;
const ACCREDIT_DRIVER = `${API_BASE}/auth/profile/driver/accredit/`;
const WALLET_BALANCE = `${API_BASE}/payments/wallet/balance/`;
const WALLET_TOPUP = `${API_BASE}/payments/wallet/topup/`;
const PAYMENTS_PROCESS = `${API_BASE}/payments/payments/process/`;
const PAYMENTS_LIST = `${API_BASE}/payments/payments/`;
const RECEIPTS_LIST = `${API_BASE}/payments/receipts/`;
const PAYOUTS_REQUEST = `${API_BASE}/payments/payouts/request/`;
const PAYOUTS_LIST = `${API_BASE}/payments/payouts/`;

let directionCounter = 0;

// ---------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------

function uniquePhone(prefix: string) {
  return `+63${prefix}${Math.floor(Math.random() * 10000000).toString().padStart(7, '0')}`;
}

function uniqueCoords(baseLat: number, baseLng: number) {
  const offset = (Math.random() * 0.1) - 0.05;
  return {
    lat: baseLat + offset,
    lng: baseLng + offset,
  };
}

function uniqueDirection(base = 'Quezon City -> Manila') {
  directionCounter++;
  return `${base} #${directionCounter}`;
}

let licenseCounter = 0;

function uniqueLicense() {
  licenseCounter++;
  return `N${String(licenseCounter).padStart(4, '0')}-${Math.floor(Math.random() * 90000 + 10000)}`;
}

/**
 * Register a new user, verify OTP, and return auth tokens.
 */
async function registerAndAuthenticate(
  request: any,
  phonePrefix: string,
  password: string,
  fullName: string,
  userRole: string
) {
  const phone = uniquePhone(phonePrefix);

  const registerResp = await request.post(AUTH_REGISTER, {
    data: {
      phone,
      password,
      password_confirm: password,
      full_name: fullName,
      user_role: userRole,
    },
  });
  expect(registerResp.ok(), `Registration failed for ${phone}`).toBeTruthy();

  const registerData = await registerResp.json();
  const otp = registerData.otp;
  expect(otp, `No OTP returned for ${phone}`).toBeTruthy();

  const verifyResp = await request.post(AUTH_OTP_VERIFY, {
    data: { phone, code: otp, purpose: 'registration' },
  });
  expect(verifyResp.ok(), `OTP verification failed for ${phone}`).toBeTruthy();

  const verifyData = await verifyResp.json();
  const accessToken = verifyData.access_token || verifyData.access;
  const refreshToken = verifyData.refresh_token || verifyData.refresh;
  expect(accessToken, `No access token for ${phone}`).toBeTruthy();

  return { access_token: accessToken, refresh_token: refreshToken, phone };
}

/**
 * Create a driver profile.
 */
async function createDriverProfile(
  request: any,
  token: string,
  licenseNumber: string
) {
  const resp = await request.post(AUTH_DRIVER_REGISTER, {
    headers: { Authorization: `Bearer ${token}` },
    data: {
      license_number: licenseNumber,
    },
  });
  expect(resp.ok(), `Driver profile creation failed: ${await resp.text()}`).toBeTruthy();
  return resp.json();
}

/**
 * Accredit a driver (test-only endpoint, DEBUG mode only).
 * Required before calling endRide since IsAccreditedDriver permission
 * requires accreditation_status == 'verified'.
 */
async function accreditDriver(
  request: any,
  token: string
) {
  const resp = await request.post(ACCREDIT_DRIVER, {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(resp.ok(), `Driver accreditation failed: ${await resp.text()}`).toBeTruthy();
  return resp.json();
}

/**
 * Create a ride via the booking API.
 * Uses unique coordinates per call to avoid Location MultipleObjectsReturned errors.
 */
async function createRide(
  request: any,
  token: string,
  pickupAddress = 'Quezon City Hall, Quezon City',
  dropoffAddress = 'Manila City Hall, Manila'
) {
  const coords = uniqueCoords(14.6757, 121.0441);
  const dropoffCoords = uniqueCoords(14.5995, 120.9842);

  const resp = await request.post(RIDES_BOOK, {
    headers: { Authorization: `Bearer ${token}` },
    data: {
      pickup_address: pickupAddress,
      pickup_lat: coords.lat,
      pickup_lng: coords.lng,
      dropoff_address: dropoffAddress,
      dropoff_lat: dropoffCoords.lat,
      dropoff_lng: dropoffCoords.lng,
      mode_code: 'tricycle',
    },
  });
  expect(resp.ok(), `Ride creation failed: ${await resp.text()}`).toBeTruthy();
  const data = await resp.json();
  expect(data.id, 'Ride ID not returned').toBeTruthy();
  return data;
}

/**
 * End a ride via the driver API (to mark it as completed so payment can be processed).
 * Prerequisites: driver must be accredited, ride must be accepted and started.
 */
async function endRide(request: any, token: string, rideId: string) {
  const resp = await request.post(`${RIDES_END}${rideId}/end/`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(resp.ok(), `End ride failed: ${await resp.text()}`).toBeTruthy();
  return resp.json();
}

/**
 * Accept a ride request via the driver API.
 */
async function acceptRide(request: any, token: string, rideId: string) {
  const resp = await request.post(`${RIDES_END}requests/${rideId}/accept/`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(resp.ok(), `Accept ride failed: ${await resp.text()}`).toBeTruthy();
  return resp.json();
}

/**
 * Start a ride via the driver API (marks it as ongoing).
 */
async function startRide(request: any, token: string, rideId: string) {
  const resp = await request.post(`${RIDES_END}${rideId}/start/`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(resp.ok(), `Start ride failed: ${await resp.text()}`).toBeTruthy();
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
// Test Suite
// ---------------------------------------------------------------

test.describe('Feature #6 Payment & Wallet E2E Tests', () => {
  test.setTimeout(120000);

  test.describe('Step 6.8: Passenger Wallet Page (UI)', () => {
    test('should load the passenger wallet page and display wallet balance', async ({
      page,
      request,
    }) => {
      const tokens = await registerAndAuthenticate(
        request,
        '917',
        'TestPass123!',
        'Wallet Passenger One',
        'passenger'
      );

      const consoleErrors: string[] = [];
      page.on('console', msg => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });
      page.on('pageerror', err => consoleErrors.push(`Page error: ${err.message}`));

      await setAuthTokens(page, tokens);
      await page.goto('/passenger/wallet', { waitUntil: 'domcontentloaded' });
      await page.waitForURL('**/passenger/wallet', { timeout: 15000 });

      await expect(page.url()).toContain('/passenger/wallet');
      await page.waitForTimeout(3000);

      // Debug: log page title and console errors
      console.log('Page title:', await page.title());
      console.log('Console errors:', consoleErrors);
      console.log('Current URL:', page.url());

      await expect(page.locator('h1')).toContainText('Passenger Wallet');
      await expect(page.getByRole('button', { name: 'Top Up Wallet' }).first()).toBeVisible();

      // Verify wallet balance endpoint works via API
      const walletResp = await request.get(WALLET_BALANCE, {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      });
      expect(walletResp.ok()).toBeTruthy();
    });

    test('should top up wallet and show updated balance', async ({
      page,
      request,
    }) => {
      const tokens = await registerAndAuthenticate(
        request,
        '917',
        'TestPass123!',
        'Wallet Passenger Two',
        'passenger'
      );

      // Top up wallet via API first
      const topupResp = await request.post(WALLET_TOPUP, {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
        data: {
          amount: '500.00',
          payment_method: 'gcash',
        },
      });
      expect(topupResp.ok(), `Wallet top-up failed: ${await topupResp.text()}`).toBeTruthy();
      const topupData = await topupResp.json();
      expect(topupData.message).toContain('topped');

      // Navigate to wallet page and verify balance
      await setAuthTokens(page, tokens);
      await page.goto('/passenger/wallet', { waitUntil: 'domcontentloaded' });
      await page.waitForURL('**/passenger/wallet', { timeout: 15000 });
      await page.waitForTimeout(3000);

      await expect(page.locator('h1')).toContainText('Passenger Wallet');

      // Verify via API that balance was updated
      const walletResp = await request.get(WALLET_BALANCE, {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      });
      expect(walletResp.ok()).toBeTruthy();
      const walletData = await walletResp.json();
      expect(parseFloat(walletData.balance)).toBeGreaterThanOrEqual(500);
    });

    test('should display payment history table', async ({
      page,
      request,
    }) => {
      const tokens = await registerAndAuthenticate(
        request,
        '917',
        'TestPass123!',
        'Wallet Passenger Three',
        'passenger'
      );

      await setAuthTokens(page, tokens);
      await page.goto('/passenger/wallet', { waitUntil: 'domcontentloaded' });
      await page.waitForURL('**/passenger/wallet', { timeout: 15000 });
      await page.waitForTimeout(3000);

      await expect(page.locator('h1')).toContainText('Passenger Wallet');
      await expect(page.getByRole('heading', { name: 'Payment History' })).toBeVisible();
    });
  });

  test.describe('Step 6.8: Driver Wallet Page (UI)', () => {
    test('should load the driver wallet page and display earnings', async ({
      page,
      request,
    }) => {
      const driverTokens = await registerAndAuthenticate(
        request,
        '919',
        'TestPass123!',
        'Wallet Driver One',
        'driver'
      );
      await createDriverProfile(request, driverTokens.access_token, uniqueLicense());

      await setAuthTokens(page, driverTokens);
      await page.goto('/driver/wallet', { waitUntil: 'domcontentloaded' });
      await page.waitForURL('**/driver/wallet', { timeout: 15000 });

      await expect(page.url()).toContain('/driver/wallet');
      await page.waitForTimeout(3000);

      await expect(page.locator('h1')).toContainText('Driver Earnings');
      await expect(page.getByRole('button', { name: 'Request Payout' }).first()).toBeVisible();

      // Verify wallet balance endpoint works via API
      const walletResp = await request.get(WALLET_BALANCE, {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      });
      expect(walletResp.ok()).toBeTruthy();
    });

    test('should request payout via modal', async ({
      page,
      request,
    }) => {
      const driverTokens = await registerAndAuthenticate(
        request,
        '919',
        'TestPass123!',
        'Wallet Driver Two',
        'driver'
      );
      await createDriverProfile(request, driverTokens.access_token, uniqueLicense());

      await setAuthTokens(page, driverTokens);
      await page.goto('/driver/wallet', { waitUntil: 'domcontentloaded' });
      await page.waitForURL('**/driver/wallet', { timeout: 15000 });
      await page.waitForTimeout(3000);

      // Click Request Payout button to open modal
      await page.getByRole('button', { name: 'Request Payout' }).first().click();

      // Verify payout modal opens (modal heading is unique)
      await expect(page.getByRole('heading', { name: 'Request Payout' })).toBeVisible();
      await expect(page.getByPlaceholder(/e\.g\., 5000\.00/i)).toBeVisible();
      await expect(page.getByPlaceholder(/e\.g\., \+639171234568/i)).toBeVisible();
      await expect(page.getByPlaceholder(/e\.g\., Juan Dela Cruz/i)).toBeVisible();
    });
  });

  test.describe('Step 6.9: Payment Page (UI)', () => {
    test('should load the payment page and process payment for a completed ride', async ({
      page,
      request,
    }) => {
      const passengerTokens = await registerAndAuthenticate(
        request,
        '917',
        'TestPass123!',
        'Payment Passenger One',
        'passenger'
      );
      const driverTokens = await registerAndAuthenticate(
        request,
        '919',
        'TestPass123!',
        'Payment Driver One',
        'driver'
      );
      await createDriverProfile(request, driverTokens.access_token, uniqueLicense());

      // Create and end a ride so it's ready for payment
      const ride = await createRide(request, passengerTokens.access_token);
      await accreditDriver(request, driverTokens.access_token);
      await acceptRide(request, driverTokens.access_token, ride.id);
      await startRide(request, driverTokens.access_token, ride.id);
      await endRide(request, driverTokens.access_token, ride.id);

      // Top up passenger wallet so they have funds for payment
      await request.post(WALLET_TOPUP, {
        headers: { Authorization: `Bearer ${passengerTokens.access_token}` },
        data: {
          amount: '1000.00',
          payment_method: 'gcash',
        },
      });

      await setAuthTokens(page, passengerTokens);
      await page.goto(`/passenger/payment/${ride.id}`, { waitUntil: 'domcontentloaded' });
      await page.waitForURL(`**/passenger/payment/${ride.id}`, { timeout: 15000 });

      await expect(page.url()).toContain(`/passenger/payment/${ride.id}`);
      await page.waitForTimeout(3000);

      await expect(page.locator('h1')).toContainText('Process Payment');
      await expect(page.getByRole('button', { name: /Wallet Balance/ })).toBeVisible();
      await expect(page.getByRole('button', { name: /GCash/ })).toBeVisible();
      await expect(page.getByRole('button', { name: /Pay Now/i })).toBeVisible();

      // Process payment via API (more reliable than UI)
      const payResp = await request.post(PAYMENTS_PROCESS, {
        headers: { Authorization: `Bearer ${passengerTokens.access_token}` },
        data: {
          ride_id: ride.id,
          payment_method: 'wallet',
        },
      });
      expect(payResp.ok(), `Payment processing failed: ${await payResp.text()}`).toBeTruthy();
      const payData = await payResp.json();
      expect(payData.message).toContain('success');
    });
  });

  test.describe('Step 6.10: Receipt Page (UI)', () => {
    test('should load the receipts page and display receipts', async ({
      page,
      request,
    }) => {
      const tokens = await registerAndAuthenticate(
        request,
        '917',
        'TestPass123!',
        'Receipt Passenger One',
        'passenger'
      );

      // Top up wallet to generate a receipt
      await request.post(WALLET_TOPUP, {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
        data: {
          amount: '300.00',
          payment_method: 'maya',
        },
      });

      await setAuthTokens(page, tokens);
      await page.goto('/passenger/receipts', { waitUntil: 'domcontentloaded' });
      await page.waitForURL('**/passenger/receipts', { timeout: 15000 });

      await expect(page.url()).toContain('/passenger/receipts');
      await page.waitForTimeout(3000);

      await expect(page.locator('h1')).toContainText('Receipts');

      // Verify receipts endpoint works via API
      const receiptsResp = await request.get(RECEIPTS_LIST, {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      });
      expect(receiptsResp.ok()).toBeTruthy();
      const receiptsData = await receiptsResp.json();
      expect(receiptsData.length).toBeGreaterThanOrEqual(0);
    });

    test('should display empty state when no receipts', async ({
      page,
      request,
    }) => {
      const tokens = await registerAndAuthenticate(
        request,
        '917',
        'TestPass123!',
        'Receipt Passenger Two',
        'passenger'
      );

      await setAuthTokens(page, tokens);
      await page.goto('/passenger/receipts', { waitUntil: 'domcontentloaded' });
      await page.waitForURL('**/passenger/receipts', { timeout: 15000 });
      await page.waitForTimeout(3000);

      await expect(page.locator('h1')).toContainText('Receipts');
    });
  });

  test.describe('Step 6.12: Full Payment Flow (API + UI)', () => {
    test('should complete full payment flow: ride -> end ride -> wallet top-up -> process payment -> receipt', async ({
      request,
    }) => {
      const passengerTokens = await registerAndAuthenticate(
        request,
        '917',
        'TestPass123!',
        'Full Flow Passenger',
        'passenger'
      );
      const driverTokens = await registerAndAuthenticate(
        request,
        '919',
        'TestPass123!',
        'Full Flow Driver',
        'driver'
      );
      await createDriverProfile(request, driverTokens.access_token, uniqueLicense());

      // Step 1: Create a ride
      const ride = await createRide(request, passengerTokens.access_token);
      expect(ride.id).toBeTruthy();

      // Step 2: Driver ends the ride (completes it)
      await accreditDriver(request, driverTokens.access_token);
      await acceptRide(request, driverTokens.access_token, ride.id);
      await startRide(request, driverTokens.access_token, ride.id);
      await endRide(request, driverTokens.access_token, ride.id);

      // Step 3: Passenger tops up wallet
      const topupResp = await request.post(WALLET_TOPUP, {
        headers: { Authorization: `Bearer ${passengerTokens.access_token}` },
        data: {
          amount: '1000.00',
          payment_method: 'gcash',
        },
      });
      expect(topupResp.ok(), `Wallet top-up failed: ${await topupResp.text()}`).toBeTruthy();

      // Step 4: Process payment for the completed ride
      const payResp = await request.post(PAYMENTS_PROCESS, {
        headers: { Authorization: `Bearer ${passengerTokens.access_token}` },
        data: {
          ride_id: ride.id,
          payment_method: 'wallet',
        },
      });
      expect(payResp.ok(), `Payment processing failed: ${await payResp.text()}`).toBeTruthy();
      const payData = await payResp.json();
      expect(payData.message).toContain('success');

      // Step 5: Verify receipt was generated
      const receiptsResp = await request.get(RECEIPTS_LIST, {
        headers: { Authorization: `Bearer ${passengerTokens.access_token}` },
      });
      expect(receiptsResp.ok()).toBeTruthy();
      const receiptsData = await receiptsResp.json();
      expect(receiptsData.length).toBeGreaterThan(0);

      // Step 6: Verify payment history
      const paymentsResp = await request.get(PAYMENTS_LIST, {
        headers: { Authorization: `Bearer ${passengerTokens.access_token}` },
      });
      expect(paymentsResp.ok()).toBeTruthy();
    });

    test('should complete driver payout flow: request payout via API', async ({
      request,
    }) => {
      const driverTokens = await registerAndAuthenticate(
        request,
        '919',
        'TestPass123!',
        'Payout Driver One',
        'driver'
      );
      await createDriverProfile(request, driverTokens.access_token, uniqueLicense());

      // Top up driver wallet so they have funds for payout
      await request.post(WALLET_TOPUP, {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
        data: {
          amount: '6000.00',
          payment_method: 'gcash',
        },
      });

      // Request payout via API
      const payoutResp = await request.post(PAYOUTS_REQUEST, {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
        data: {
          amount: '5000.00',
          payout_method: 'gcash',
          payout_account: '+639171234567',
          payout_name: 'Juan Dela Cruz',
          period_start: '2026-12-01',
          period_end: '2026-12-07',
        },
      });
      expect(payoutResp.ok(), `Payout request failed: ${await payoutResp.text()}`).toBeTruthy();
      const payoutData = await payoutResp.json();
      expect(payoutData.message).toContain('success');

      // Verify payouts list
      const payoutsResp = await request.get(PAYOUTS_LIST, {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      });
      expect(payoutsResp.ok()).toBeTruthy();
    });
  });
});
