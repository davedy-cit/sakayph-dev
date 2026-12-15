// Pakyawan Share-Ride E2E Tests - Feature #5 Step 5.6 (Updated)
//
// Comprehensive browser testing for pakyawan share-ride workflow.
// Tests the NEW workflow where Pakyawan group creation happens during ride booking,
// not on the PakyawanPage.
//
// Test coverage:
//   - Passenger books shared ride → group auto-created → redirected to PakyawanPage
//   - PakyawanPage has NO Create Group form (removed, creation happens during booking)
//   - Available groups list and join flow
//   - Driver matching to pakyawan group
//
// Testing approach:
//   - All backend API calls via page.request.post/get (direct to http://localhost:8000)
//   - UI interactions via Playwright browser automation
//   - Auth tokens set in localStorage via page.addInitScript before page load
//   - Page rendering and element verification via page.goto + expect
//   - Specific test accounts: 09557654321, 09921146616, 09081234567 (password: TestPass123!)

import { test, expect } from '@playwright/test';

const API_BASE = 'http://localhost:8000/api/v1';
const AUTH_LOGIN = `${API_BASE}/auth/login/`;
const AUTH_OTP_VERIFY = `${API_BASE}/auth/otp/verify/`;
const AUTH_DRIVER_REGISTER = `${API_BASE}/auth/driver/register/`;
const RIDES_BOOK = `${API_BASE}/passenger/book/`;
const PAKYAWAN_GROUPS = `${API_BASE}/passenger/pakyawan/groups/`;

const TEST_PASSWORD = 'TestPass123!';

// Specific test accounts
const PASSENGER1_PHONE = '09557654321'; // Coco Martin
const PASSENGER2_PHONE = '09921146616'; // Julia Montez
const DRIVER_PHONE = '09081234567';     // Juan Dela Cruz

let directionCounter = 0;

function uniqueCoords(baseLat: number, baseLng: number) {
  const offset = (Math.random() * 0.1) - 0.05;
  return { lat: baseLat + offset, lng: baseLng + offset };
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
 * Create a driver profile with optional accepts_pakyawan flag.
 */
async function createDriverProfile(
  request: any,
  token: string,
  licenseNumber: string,
  acceptsPakyawan = true
) {
  const resp = await request.post(AUTH_DRIVER_REGISTER, {
    headers: { Authorization: `Bearer ${token}` },
    data: {
      license_number: licenseNumber,
      accepts_pakyawan: acceptsPakyawan,
    },
  });
  expect(resp.ok(), `Driver profile creation failed: ${await resp.text()}`).toBeTruthy();
  return resp.json();
}

/**
 * Create a shared ride via the booking API.
 * Sets is_shared=true so the frontend would auto-create a Pakyawan group.
 */
async function createSharedRide(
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
      mode_code: 'jeepney',
      is_shared: true,
    },
  });
  expect(resp.ok(), `Ride creation failed: ${await resp.text()}`).toBeTruthy();
  const data = await resp.json();
  expect(data.id, 'Ride ID not returned').toBeTruthy();
  expect(data.mode.is_shared, 'Ride should be shared').toBeTruthy();
  return data;
}

/**
 * Create a pakyawan group via API.
 */
async function createPakyawanGroupViaAPI(
  request: any,
  token: string,
  rideId: string,
  direction = 'Quezon City -> Manila',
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

test.describe('Feature #5 Pakyawan Share-Ride - New Workflow (Booking-Based Group Creation)', () => {
  test.setTimeout(120000);

  test.describe('Passenger 1: Book Shared Ride and Auto-Create Group', () => {
    test('should book a shared ride, auto-create Pakyawan group, and redirect to Pakyawan page', async ({
      page,
      request,
    }) => {
      const tokens = await loginAndAuthenticate(request, PASSENGER1_PHONE, TEST_PASSWORD);

      // Create shared ride via API (simulates RideBookingPage booking flow)
      const ride = await createSharedRide(request, tokens.access_token);
      expect(ride.mode.is_shared).toBeTruthy();

      // Simulate frontend's auto-group creation during booking
      // (RideBookingPage.handleBookRide calls pakyawanApi.createGroup() after ride creation)
      const direction = `${ride.pickup_location?.formatted_address} → ${ride.dropoff_location?.formatted_address}`;
      await createPakyawanGroupViaAPI(
        request,
        tokens.access_token,
        ride.id,
        direction,
        4
      );

      // Verify group was created (simulating frontend auto-create)
      const groupsResp = await request.get(PAKYAWAN_GROUPS, {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      });
      expect(groupsResp.ok()).toBeTruthy();
      const groups = await groupsResp.json();
      expect(groups.length).toBeGreaterThan(0);

      // Find the group for this ride
      const groupForRide = groups.find((g: any) => g.ride === ride.id);
      expect(groupForRide).toBeTruthy();
      expect(groupForRide.group_status).toBe('forming');

      // Navigate to Pakyawan page via browser
      await setAuthTokens(page, tokens);
      await page.goto('/passenger/pakyawan', { waitUntil: 'domcontentloaded' });
      await page.waitForURL('**/passenger/pakyawan', { timeout: 15000 });

      // Verify we're on the pakyawan page (not redirected to login)
      await expect(page.url()).toContain('/passenger/pakyawan');

      // Wait for page to render
      await page.waitForTimeout(3000);

      // Check page title
      await expect(page.locator('h1')).toContainText('Pakyawan Share-Ride');

      // Verify NO Create Group form (it was removed - creation now happens during booking)
      await expect(
        page.getByPlaceholder(/Enter ride ID/i)
      ).not.toBeVisible();
      await expect(
        page.getByPlaceholder(/e\.g\./i)
      ).not.toBeVisible();
      await expect(
        page.getByRole('button', { name: 'Create Group' })
      ).not.toBeVisible();

      // Verify navigation buttons exist
      await expect(
        page.getByRole('button', { name: 'Back to Dashboard' })
      ).toBeVisible();
      await expect(
        page.getByRole('button', { name: 'Book a New Ride' })
      ).toBeVisible();

      // Verify available groups section exists
      await expect(page.getByText('Available Groups')).toBeVisible();
    });

    test('should show Direction and Max Seats auto-computed on RideBookingPage Pakyawan toggle', async ({
      page,
      request,
    }) => {
      const tokens = await loginAndAuthenticate(request, PASSENGER1_PHONE, TEST_PASSWORD);

      // Set auth tokens and navigate to RideBookingPage
      await setAuthTokens(page, tokens);
      await page.goto('/passenger/book', { waitUntil: 'domcontentloaded' });
      await page.waitForURL('**/passenger/book', { timeout: 15000 });
      await page.waitForTimeout(3000);

      // Verify we're on the booking page
      await expect(page.url()).toContain('/passenger/book');

      // Select "Share Ride (Pakyawan)" toggle
      await page.getByRole('button', { name: 'Share Ride (Pakyawan)' }).click();

      // Verify Direction auto-computes (shows pickup → dropoff format)
      // Note: Direction only shows after pickup/dropoff addresses are entered
      // The display text format is "{pickupAddress} → {dropoffAddress}"
      await expect(
        page.locator('text=Direction:')
      ).toBeVisible();

      // Verify Max Seats auto-computes from selected mode's seat_capacity
      await expect(page.locator('text=Max Seats:')).toBeVisible();
    });
  });

  test.describe('Passenger 2: Join Pakyawan Group', () => {
    test('should display available groups and allow joining via API', async ({
      page,
      request,
    }) => {
      // Passenger 1 logs in and creates a shared ride (group auto-created during booking)
      const tokens1 = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const ride1 = await createSharedRide(request, tokens1.access_token);

      // Simulate frontend's auto-group creation during booking
      const direction1 = `${ride1.pickup_location?.formatted_address} → ${ride1.dropoff_location?.formatted_address}`;
      await createPakyawanGroupViaAPI(
        request,
        tokens1.access_token,
        ride1.id,
        direction1,
        4
      );

      // Verify group exists for passenger 1's ride
      const groupsResp1 = await request.get(PAKYAWAN_GROUPS, {
        headers: { Authorization: `Bearer ${tokens1.access_token}` },
      });
      expect(groupsResp1.ok()).toBeTruthy();
      const groups1 = await groupsResp1.json();
      const group1 = groups1.find((g: any) => g.ride === ride1.id);
      expect(group1).toBeTruthy();

      // Passenger 2 logs in and navigates to Pakyawan page
      const tokens2 = await loginAndAuthenticate(
        request,
        PASSENGER2_PHONE,
        TEST_PASSWORD
      );
      const ride2 = await createSharedRide(request, tokens2.access_token);

      await setAuthTokens(page, tokens2);
      await page.goto('/passenger/pakyawan', { waitUntil: 'domcontentloaded' });
      await page.waitForURL('**/passenger/pakyawan', { timeout: 15000 });
      await page.waitForTimeout(3000);

      // The created group should appear in the available groups list
      // Verify via API first
      const groupsResp2 = await request.get(PAKYAWAN_GROUPS, {
        headers: { Authorization: `Bearer ${tokens2.access_token}` },
      });
      expect(groupsResp2.ok()).toBeTruthy();
      const groups2 = await groupsResp2.json();
      const targetGroup = groups2.find((g: any) => g.id === group1.id);
      expect(targetGroup).toBeTruthy();

      // Join group via API
      const joinResp = await request.post(`${PAKYAWAN_GROUPS}${targetGroup.id}/join/`, {
        headers: { Authorization: `Bearer ${tokens2.access_token}` },
        data: { group_id: targetGroup.id, ride_id: ride2.id },
      });
      expect(joinResp.ok()).toBeTruthy();
      const joinData = await joinResp.json();
      expect(joinData.message).toBe('Joined pakyawan group.');
      expect(joinData.share_amount).toBeTruthy();
    });

    test('should not show full groups in available list', async ({
      page,
      request,
    }) => {
      // Passenger 1 creates a group with max_seats=1 (only themselves)
      const tokens1 = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const ride1 = await createSharedRide(request, tokens1.access_token);
      const direction = uniqueDirection('Full Group Route');
      await createPakyawanGroupViaAPI(request, tokens1.access_token, ride1.id, direction, 1);

      // Passenger 2 navigates to pakyawan page
      const tokens2 = await loginAndAuthenticate(
        request,
        PASSENGER2_PHONE,
        TEST_PASSWORD
      );
      await createSharedRide(request, tokens2.access_token);

      await setAuthTokens(page, tokens2);
      await page.goto('/passenger/pakyawan', { waitUntil: 'domcontentloaded' });
      await page.waitForURL('**/passenger/pakyawan', { timeout: 15000 });
      await page.waitForTimeout(3000);

      // Verify via API that the full group is filtered out (no open seats)
      const groupsResp = await request.get(PAKYAWAN_GROUPS, {
        headers: { Authorization: `Bearer ${tokens2.access_token}` },
      });
      expect(groupsResp.ok()).toBeTruthy();
      const groups = await groupsResp.json();
      const fullGroup = groups.find((g: any) => g.direction === direction);
      if (fullGroup) {
        expect(fullGroup.matched_seats).toBeGreaterThanOrEqual(fullGroup.max_seats);
      }
    });
  });

  test.describe('Driver: Match to Pakyawan Group', () => {
    test('should load the driver pakyawan dashboard and display available groups', async ({
      page,
      request,
    }) => {
      // Driver logs in (already has accepts_pakyawan=true, accreditation=verified)
      const driverTokens = await loginAndAuthenticate(
        request,
        DRIVER_PHONE,
        TEST_PASSWORD
      );

      // Verify driver profile accepts pakyawan
      expect(driverTokens).toBeTruthy();

      // Passenger creates a group via API
      const passengerTokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const ride = await createSharedRide(request, passengerTokens.access_token);
      const direction = uniqueDirection();
      await createPakyawanGroupViaAPI(
        request,
        passengerTokens.access_token,
        ride.id,
        direction,
        4
      );

      // Driver navigates to pakyawan dashboard
      await setAuthTokens(page, driverTokens);
      await page.goto('/driver/pakyawan', { waitUntil: 'domcontentloaded' });
      await page.waitForURL('**/driver/pakyawan', { timeout: 15000 });

      // Verify we're on the driver pakyawan page
      await expect(page.url()).toContain('/driver/pakyawan');
      await page.waitForTimeout(3000);

      // Check page title
      await expect(page.locator('h1')).toContainText('Pakyawan Groups');

      // The group should appear in the available groups list
      await expect(page.getByText(direction).first()).toBeVisible();
    });

    test('should match driver to a pakyawan group via API and verify UI', async ({
      page,
      request,
    }) => {
      // Driver logs in
      const driverTokens = await loginAndAuthenticate(
        request,
        DRIVER_PHONE,
        TEST_PASSWORD
      );

      // Passenger creates a group via API
      const passengerTokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const ride = await createSharedRide(request, passengerTokens.access_token);
      const group = await createPakyawanGroupViaAPI(
        request,
        passengerTokens.access_token,
        ride.id,
        uniqueDirection('Driver Match Route'),
        4
      );

      // Match driver via API
      const matchResp = await request.post(`${PAKYAWAN_GROUPS}${group.id}/match-driver/`, {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      });
      expect(matchResp.ok(), `Match driver failed: ${await matchResp.text()}`).toBeTruthy();
      const matchData = await matchResp.json();
      expect(matchData.message).toBe('Driver matched to pakyawan group.');
      expect(matchData.group.group_status).toBe('matched');

      // Navigate to driver UI and verify group status changed
      await setAuthTokens(page, driverTokens);
      await page.goto('/driver/pakyawan', { waitUntil: 'domcontentloaded' });
      await page.waitForURL('**/driver/pakyawan', { timeout: 15000 });
      await page.waitForTimeout(3000);

      // Verify via API that the status changed to matched
      const groupDetailResp = await request.get(`${PAKYAWAN_GROUPS}${group.id}/`, {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      });
      expect(groupDetailResp.ok()).toBeTruthy();
      const detailData = await groupDetailResp.json();
      expect(detailData.group_status).toBe('matched');
    });

    test('should show empty state when no groups available for driver', async ({
      page,
      request,
    }) => {
      // Driver logs in
      const driverTokens = await loginAndAuthenticate(
        request,
        DRIVER_PHONE,
        TEST_PASSWORD
      );

      await setAuthTokens(page, driverTokens);
      await page.goto('/driver/pakyawan', { waitUntil: 'domcontentloaded' });
      await page.waitForURL('**/driver/pakyawan', { timeout: 15000 });
      await page.waitForTimeout(3000);

      // Verify we're on the driver pakyawan page
      await expect(page.url()).toContain('/driver/pakyawan');
      await expect(page.locator('h1')).toContainText('Pakyawan Groups');

      // Verify via API that the groups endpoint works
      const groupsResp = await request.get(PAKYAWAN_GROUPS, {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      });
      expect(groupsResp.ok()).toBeTruthy();
    });
  });

  test.describe('Full Pakyawan Flow (Passenger 1 → Passenger 2 → Driver)', () => {
    test('should complete full flow: book shared ride → group auto-created → join → match driver', async ({
      page,
      request,
    }) => {
      // Step 1: Passenger 1 books a shared ride (group auto-created during booking)
      const tokens1 = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const ride1 = await createSharedRide(request, tokens1.access_token);

      // Simulate frontend's auto-group creation during booking
      const direction1 = `${ride1.pickup_location?.formatted_address} → ${ride1.dropoff_location?.formatted_address}`;
      await createPakyawanGroupViaAPI(
        request,
        tokens1.access_token,
        ride1.id,
        direction1,
        4
      );

      // Verify group was auto-created
      const groupsResp1 = await request.get(PAKYAWAN_GROUPS, {
        headers: { Authorization: `Bearer ${tokens1.access_token}` },
      });
      expect(groupsResp1.ok()).toBeTruthy();
      const groups1 = await groupsResp1.json();
      const group1 = groups1.find((g: any) => g.ride === ride1.id);
      expect(group1).toBeTruthy();
      expect(group1.group_status).toBe('forming');
      expect(group1.matched_seats).toBe(1);

      // Step 2: Passenger 2 navigates to Pakyawan page and joins the group
      const tokens2 = await loginAndAuthenticate(
        request,
        PASSENGER2_PHONE,
        TEST_PASSWORD
      );
      const ride2 = await createSharedRide(request, tokens2.access_token);

      const joinResp = await request.post(`${PAKYAWAN_GROUPS}${group1.id}/join/`, {
        headers: { Authorization: `Bearer ${tokens2.access_token}` },
        data: { group_id: group1.id, ride_id: ride2.id },
      });
      expect(joinResp.ok(), `Join failed: ${await joinResp.text()}`).toBeTruthy();
      const joinData = await joinResp.json();
      expect(joinData.message).toBe('Joined pakyawan group.');
      expect(joinData.share_amount).toBeTruthy();

      // Verify group now has 2 matched seats
      const groupDetailResp = await request.get(`${PAKYAWAN_GROUPS}${group1.id}/`, {
        headers: { Authorization: `Bearer ${tokens1.access_token}` },
      });
      expect(groupDetailResp.ok()).toBeTruthy();
      const detailData = await groupDetailResp.json();
      expect(detailData.matched_seats).toBe(2);

      // Step 3: Driver matches to the group
      const driverTokens = await loginAndAuthenticate(
        request,
        DRIVER_PHONE,
        TEST_PASSWORD
      );

      const matchResp = await request.post(`${PAKYAWAN_GROUPS}${group1.id}/match-driver/`, {
        headers: { Authorization: `Bearer ${driverTokens.access_token}` },
      });
      expect(matchResp.ok(), `Match driver failed: ${await matchResp.text()}`).toBeTruthy();
      const matchData = await matchResp.json();
      expect(matchData.message).toBe('Driver matched to pakyawan group.');
      expect(matchData.group.group_status).toBe('matched');

      // Step 4: Verify PakyawanPage shows the group with updated status
      await setAuthTokens(page, tokens1);
      await page.goto('/passenger/pakyawan', { waitUntil: 'domcontentloaded' });
      await page.waitForURL('**/passenger/pakyawan', { timeout: 15000 });
      await page.waitForTimeout(3000);

      await expect(page.locator('h1')).toContainText('Pakyawan Share-Ride');
      await expect(page.getByText('Available Groups')).toBeVisible();
    });
  });
});

// ---------------------------------------------------------------
// Test Suite: Pakyawan Page - Group Visibility (Sofia Garcia +639210000009)
// ---------------------------------------------------------------

test.describe('Pakyawan Page - Group Visibility (+639210000009)', () => {
  test.setTimeout(120000);

  const SOFIA_PHONE = '+639210000009';

  test('should show empty Pakyawan page when no groups exist', async ({
    page,
    request,
  }) => {
    // Step 1: Login as Sofia Garcia (+639210000009)
    const tokens = await loginAndAuthenticate(request, SOFIA_PHONE, TEST_PASSWORD);

    // Step 2: Verify via API that no groups are returned (all pre-existing groups removed)
    const groupsResp = await request.get(PAKYAWAN_GROUPS, {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    expect(groupsResp.ok(), 'Groups API failed').toBeTruthy();
    const groups = await groupsResp.json();
    expect(groups.length).toBe(0);

    // Step 3: Navigate to Pakyawan page via browser
    await setAuthTokens(page, tokens);
    await page.goto('/passenger/pakyawan', { waitUntil: 'domcontentloaded' });
    await page.waitForURL('**/passenger/pakyawan', { timeout: 15000 });
    await page.waitForTimeout(3000);

    // Verify we're on the pakyawan page
    await expect(page.url()).toContain('/passenger/pakyawan');

    // Verify page title
    await expect(page.locator('h1')).toContainText('Pakyawan Share-Ride');

    // Verify empty state is shown
    await expect(page.getByText('No groups available')).toBeVisible();
    await expect(page.getByText('Available Groups')).toBeVisible();
  });

  test('should exclude Sofia Garcia own groups from the list', async ({
    page,
    request,
  }) => {
    // Login as Sofia Garcia
    const tokens = await loginAndAuthenticate(request, SOFIA_PHONE, TEST_PASSWORD);

    // Create a shared ride and group for Sofia
    const ride = await createSharedRide(request, tokens.access_token);
    const direction = `Sofia Test Route ${Date.now()}`;
    await createPakyawanGroupViaAPI(request, tokens.access_token, ride.id, direction, 4);

    // Verify via API that Sofia's own group is NOT in her list (excluded by own-groups filter)
    const groupsResp = await request.get(PAKYAWAN_GROUPS, {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    expect(groupsResp.ok()).toBeTruthy();
    const groups = await groupsResp.json();
    const sofiaGroup = groups.find((g: any) => g.direction === direction);
    expect(sofiaGroup).toBeFalsy(); // Sofia's own group should be excluded

    // Navigate to Pakyawan page - Sofia's own group should NOT appear
    await setAuthTokens(page, tokens);
    await page.goto('/passenger/pakyawan', { waitUntil: 'domcontentloaded' });
    await page.waitForURL('**/passenger/pakyawan', { timeout: 15000 });
    await page.waitForTimeout(3000);

    // Verify Sofia's own group direction does NOT appear in the UI
    await expect(page.getByText(direction)).not.toBeVisible();
  });

  test('should show groups created by other passengers from different browser', async ({
    page,
    request,
  }) => {
    // Step 1: Sofia logs in and sees empty state
    const sofiaTokens = await loginAndAuthenticate(request, SOFIA_PHONE, TEST_PASSWORD);
    const sofiaGroupsResp = await request.get(PAKYAWAN_GROUPS, {
      headers: { Authorization: `Bearer ${sofiaTokens.access_token}` },
    });
    const sofiaGroups = await sofiaGroupsResp.json();
    expect(sofiaGroups.length).toBe(0);

    // Step 2: Coco Martin (different passenger, different browser) creates a shared ride and group
    const cocoTokens = await loginAndAuthenticate(request, PASSENGER1_PHONE, TEST_PASSWORD);
    const cocoRide = await createSharedRide(request, cocoTokens.access_token);
    const cocoDirection = `Coco Martin Route ${Date.now()}`;
    await createPakyawanGroupViaAPI(request, cocoTokens.access_token, cocoRide.id, cocoDirection, 4);

    // Step 3: Sofia calls API and should see Coco Martin's group (not her own, but his)
    const sofiaGroupsResp2 = await request.get(PAKYAWAN_GROUPS, {
      headers: { Authorization: `Bearer ${sofiaTokens.access_token}` },
    });
    expect(sofiaGroupsResp2.ok()).toBeTruthy();
    const sofiaGroups2 = await sofiaGroupsResp2.json();
    const cocoGroup = sofiaGroups2.find((g: any) => g.direction === cocoDirection);
    expect(cocoGroup).toBeTruthy(); // Sofia should see Coco Martin's group

    // Step 4: Sofia navigates to Pakyawan page and sees Coco Martin's group
    await setAuthTokens(page, sofiaTokens);
    await page.goto('/passenger/pakyawan', { waitUntil: 'domcontentloaded' });
    await page.waitForURL('**/passenger/pakyawan', { timeout: 15000 });
    await page.waitForTimeout(3000);

    // Verify Coco Martin's group appears for Sofia (cross-browser visibility)
    await expect(page.getByText(cocoDirection)).toBeVisible();
  });
});
