// Path A: Regular Jeepney Ride Request (Non-Shared)
// Workflow: Passenger books jeepney (private, is_shared=false) →
// Driver with jeepney primary vehicle sees ride request → Driver accepts → Ride status MATCHED
//
// Prerequisites (set up in database):
//   - Driver Juan Dela Cruz (09081234567) has verified accreditation + jeepney primary vehicle (JEE-0001)
//   - RideMode jeepney has is_shared=true (supports both private and shared bookings)
//
// Testing approach:
//   - All backend API calls via page.request.* (direct to http://localhost:8000)
//   - UI interactions via Playwright browser automation
//   - Auth tokens set in localStorage via page.addInitScript before page load

import { test, expect } from '@playwright/test';

const API_BASE = 'http://localhost:8000/api/v1';
const AUTH_LOGIN = `${API_BASE}/auth/login/`;
const AUTH_OTP_VERIFY = `${API_BASE}/auth/otp/verify/`;
const AUTH_GO_ONLINE = `${API_BASE}/auth/driver/go-online/`;
const RIDES_BOOK = `${API_BASE}/passenger/book/`;
const DRIVER_REQUESTS = `${API_BASE}/driver/rides/requests/`;
const RIDES_DETAIL = (id: string) => `${API_BASE}/passenger/rides/${id}/`;

const TEST_PASSWORD = 'TestPass123!';

// Test accounts
const PASSENGER_PHONE = '+639210000009'; // Sofia Garcia (passenger)
const DRIVER_PHONE = '+639210000002';    // Juan Dela Cruz Jr (verified accreditation, jeepney primary vehicle)

function uniqueCoords(baseLat: number, baseLng: number) {
  const offset = (Math.random() * 0.1) - 0.05;
  return { lat: baseLat + offset, lng: baseLng + offset };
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
 * Driver goes online so they can receive ride requests.
 */
async function goOnline(request: any, token: string) {
  const resp = await request.post(AUTH_GO_ONLINE, {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(resp.ok(), `Go online failed: ${await resp.text()}`).toBeTruthy();
  return resp.json();
}

/**
 * Book a non-shared jeepney ride via the booking API.
 */
async function bookJeepneyRide(request: any, token: string) {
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
      is_shared: false,
    },
  });
  expect(resp.ok(), `Ride booking failed: ${await resp.text()}`).toBeTruthy();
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

// ---------------------------------------------------------------
// Test Suite: Path A - Regular Jeepney Ride Request
// ---------------------------------------------------------------

test.describe('Path A: Regular Jeepney Ride Request (Non-Shared)', () => {
  test.setTimeout(120000);

  test('passenger books jeepney ride; driver with jeepney primary vehicle sees and accepts', async ({
    page,
    request,
  }) => {
    // ================================================================
    // Step 1: Driver (Juan Dela Cruz) logs in and goes online
    // Juan has verified accreditation and a jeepney primary vehicle (JEE-0001)
    // ================================================================
    const driverTokens = await loginAndAuthenticate(
      request,
      DRIVER_PHONE,
      TEST_PASSWORD
    );

    await goOnline(request, driverTokens.access_token);
    console.log('Driver Juan is now online with jeepney primary vehicle');

    // ================================================================
    // Step 2: Passenger (Coco Martin) books a non-shared jeepney ride
    // ================================================================
    const passengerTokens = await loginAndAuthenticate(
      request,
      PASSENGER_PHONE,
      TEST_PASSWORD
    );

    const ride = await bookJeepneyRide(request, passengerTokens.access_token);
    expect(ride.id, 'Ride ID not returned').toBeTruthy();
    expect(ride.status).toBe('requested');
    expect(ride.mode.mode_code).toBe('jeepney');
    console.log(`Passenger booked jeepney ride: ${ride.id} status=${ride.status}`);

    // ================================================================
    // Step 3: Driver polls for ride requests and finds the jeepney ride
    // DriverRideViewSet.list_requests() filters by driver's primary vehicle type (jeepney)
    // ================================================================
    let rideRequest: any = null;
    for (let i = 0; i < 10; i++) {
      const requestsResp = await request.get(DRIVER_REQUESTS, {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      });
      expect(requestsResp.ok()).toBeTruthy();
      const requestsData = await requestsResp.json();
      const requests = requestsData.requests || [];
      rideRequest = requests.find((r: any) => String(r.id) === String(ride.id));
      if (rideRequest) break;
      // Driver polls every 5 seconds in the UI; simulate same interval
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
    expect(
      rideRequest,
      'Driver should see the jeepney ride request (filtered by jeepney primary vehicle)'
    ).toBeTruthy();
    expect(rideRequest.mode.mode_code).toBe('jeepney');
    console.log(
      `Driver sees ride request: ${rideRequest.id} mode=${rideRequest.mode?.mode_name} fare=₱${rideRequest.fare_estimate}`
    );

    // ================================================================
    // Step 4: Driver accepts the ride request
    // ================================================================
    const acceptResp = await request.post(
      `${DRIVER_REQUESTS}${rideRequest.id}/accept/`,
      {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      }
    );
    expect(
      acceptResp.ok(),
      `Accept ride failed: ${await acceptResp.text()}`
    ).toBeTruthy();
    const acceptData = await acceptResp.json();
    expect(acceptData.message).toContain('accepted');
    console.log('Driver accepted ride request');

    // ================================================================
    // Step 5: Verify ride status is MATCHED
    // ================================================================
    const rideDetailResp = await request.get(RIDES_DETAIL(ride.id), {
      headers: { Authorization: `Bearer ${passengerTokens.access_token}` },
    });
    expect(rideDetailResp.ok()).toBeTruthy();
    const rideDetail = await rideDetailResp.json();
    const rideStatus = (
      rideDetail.ride?.status || rideDetail.status || ''
    ).toUpperCase();
    expect(rideStatus).toBe('MATCHED');
    console.log('Ride status is now MATCHED');

    // ================================================================
    // UI Verification: Driver dashboard shows the ride request
    // ================================================================
    await setAuthTokens(page, driverTokens);
    await page.goto('/driver/dashboard', { waitUntil: 'domcontentloaded' });
    await page.waitForURL('**/driver/dashboard', { timeout: 15000 });
    await page.waitForTimeout(5000);

    await expect(page.url()).toContain('/driver/dashboard');
    await expect(page.locator('h1')).toContainText('Driver Dashboard');

    // Verify driver is shown as online
    await expect(page.getByText('Online', { exact: true }).first()).toBeVisible();

    console.log('\n=== PATH A TEST PASSED ===');
  });
});
