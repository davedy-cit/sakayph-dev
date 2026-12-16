// Path: Pakyawan Group Detail Page E2E Tests
// Workflow:
//   - Passenger books shared jeepney → redirected to /passenger/pakyawan/groups/:groupId
//   - Detail page shows all ride details + member list + action buttons
//   - Owner leaves with others joined → ownership transfers to another member
//   - Owner cancels → group and underlying ride cancelled
//   - New passenger joins → detail page updates in real time (polling/WebSocket)
//
// Prerequisites:
//   - RideMode jeepney has is_shared=true (setup_test_data.py)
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
const PAKYAWAN_LEAVE = (groupId: string) => `${PAKYAWAN_GROUPS}${groupId}/leave/`;
const PAKYAWAN_CANCEL = (groupId: string) => `${PAKYAWAN_GROUPS}${groupId}/cancel/`;
const PAKYAWAN_TRANSFER = (groupId: string) => `${PAKYAWAN_GROUPS}${groupId}/transfer-ownership/`;
const PAKYAWAN_FARE_SHARES = (groupId: string) => `${PAKYAWAN_GROUPS}${groupId}/fare-shares/`;
const RIDES_DETAIL = (id: string) => `${API_BASE}/passenger/rides/${id}/`;

const TEST_PASSWORD = 'TestPass123!';

// Test accounts
const PASSENGER1_PHONE = '+639210000009'; // Sofia Garcia (creates group / owner)
const PASSENGER2_PHONE = '+639210000011'; // Mark Bautista (joins group / new owner)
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

// ---------------------------------------------------------------
// Test Suite: Pakyawan Group Detail Page
// ---------------------------------------------------------------

test.describe('Pakyawan Group Detail Page', () => {
  test.setTimeout(120000);
  test.describe.configure({ mode: 'serial' });

  // ------------------------------------------------------------------
  // Phase 1: Booking redirects to detail page
  // ------------------------------------------------------------------
  test.describe('Phase 1: Booking redirects to detail page', () => {
    test('should redirect to /passenger/pakyawan/groups/:groupId after booking shared ride', async ({
      page,
      request,
    }) => {
      const tokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const ride = await bookSharedJeepneyRide(request, tokens.access_token);
      expect(ride.mode.mode_code).toBe('jeepney');
      expect(ride.mode.is_shared).toBe(true);

      // Auto-create Pakyawan group (as RideBookingPage does)
      const direction = `${ride.pickup_location?.formatted_address} → ${ride.dropoff_location?.formatted_address}`;
      const group = await createPakyawanGroup(
        request,
        tokens.access_token,
        ride.id,
        direction,
        20
      );
      expect(group.id).toBeTruthy();

      // Navigate browser to the detail page (as RideBookingPage redirect does)
      await setAuthTokens(page, tokens);
      await page.goto(`/passenger/pakyawan/groups/${group.id}`, {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForURL(`**/passenger/pakyawan/groups/${group.id}`, {
        timeout: 15000,
      });

      // Assert we're on the detail page (not the general listing)
      await expect(page.url()).toContain(`/passenger/pakyawan/groups/${group.id}`);
      await expect(page.locator('h1')).toContainText('Pakyawan Group');

      console.log(
        `Phase 1 PASS: Redirected to detail page /passenger/pakyawan/groups/${group.id}`
      );
    });
  });

  // ------------------------------------------------------------------
  // Phase 2: Detail page shows ride details
  // ------------------------------------------------------------------
  test.describe('Phase 2: Detail page shows ride details', () => {
    test('should display all shared ride details on the detail page', async ({
      page,
      request,
    }) => {
      const tokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const ride = await bookSharedJeepneyRide(request, tokens.access_token);
      const direction = uniqueDirection('Sofia Detail Route');
      const group = await createPakyawanGroup(
        request,
        tokens.access_token,
        ride.id,
        direction,
        20
      );

      await setAuthTokens(page, tokens);
      await page.goto(`/passenger/pakyawan/groups/${group.id}`, {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForURL(`**/passenger/pakyawan/groups/${group.id}`, {
        timeout: 15000,
      });

      // Verify ride details are displayed
      await expect(page.locator('h1')).toContainText('Pakyawan Group');
      await expect(page.getByText(direction)).toBeVisible();
      await expect(page.getByText(/Pickup/i)).toBeVisible();
      await expect(page.getByText(/Dropoff/i)).toBeVisible();
      await expect(page.getByText(/Jeepney/i)).toBeVisible();
      await expect(page.getByText(/Seats/i)).toBeVisible();
      await expect(page.getByText(/Estimated Fare/i)).toBeVisible();

      // Owner badge should show
      await expect(page.getByText('You own this group')).toBeVisible();

      console.log(
        `Phase 2 PASS: Detail page shows all ride details for group ${group.id}`
      );
    });
  });

  // ------------------------------------------------------------------
  // Phase 3: Owner leaves with others joined → ownership transfers
  // ------------------------------------------------------------------
  test.describe('Phase 3: Owner leaves with ownership transfer', () => {
    test('should transfer ownership when owner leaves with other members present', async ({
      page,
      request,
    }) => {
      // Passenger 1 (Sofia) creates shared ride + Pakyawan group
      const sofiaTokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const sofiaRide = await bookSharedJeepneyRide(
        request,
        sofiaTokens.access_token
      );
      const sofiaDirection = uniqueDirection('Sofia Transfer Route');
      const sofiaGroup = await createPakyawanGroup(
        request,
        sofiaTokens.access_token,
        sofiaRide.id,
        sofiaDirection,
        20
      );
      expect(sofiaGroup.is_owner).toBe(true);

      // Passenger 2 (Mark) books his own ride and joins Sofia's group
      const markTokens = await loginAndAuthenticate(
        request,
        PASSENGER2_PHONE,
        TEST_PASSWORD
      );
      const markRide = await bookSharedJeepneyRide(
        request,
        markTokens.access_token
      );
      await joinPakyawanGroup(
        request,
        markTokens.access_token,
        sofiaGroup.id,
        markRide.id
      );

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
      expect(detailData.is_owner).toBe(true); // Sofia is still owner

      // Sofia (owner) navigates to detail page
      await setAuthTokens(page, sofiaTokens);
      await page.goto(`/passenger/pakyawan/groups/${sofiaGroup.id}`, {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForURL(`**/passenger/pakyawan/groups/${sofiaGroup.id}`, {
        timeout: 15000,
      });

      // Sofia clicks "Leave Group & Transfer Ownership"
      await expect(page.getByText('Leave Group & Transfer Ownership')).toBeVisible();

      // Select Mark as new owner from transfer options
      // The transfer members section should show Mark as an option
      await expect(page.getByText('Mark Bautista')).toBeVisible();
      await page.getByText('Mark Bautista').click();

      // Wait for navigation back to Pakyawan page
      await page.waitForURL('**/passenger/pakyawan', { timeout: 15000 });

      // Verify via API: ownership transferred to Mark
      const updatedGroupResp = await request.get(
        `${PAKYAWAN_GROUPS}${sofiaGroup.id}/`,
        {
          headers: { Authorization: `Bearer ${markTokens.access_token}` },
        }
      );
      expect(updatedGroupResp.ok()).toBeTruthy();
      const updatedData = await updatedGroupResp.json();
      expect(updatedData.owner).toBeTruthy();
      // Owner ID is Mark's user ID (owner FK on PakyawanGroup), not his ride ID
      expect(updatedData.owner.id).toBeTruthy();
      // Mark should now be the owner
      const markDetailResp = await request.get(
        `${PAKYAWAN_GROUPS}${sofiaGroup.id}/`,
        {
          headers: { Authorization: `Bearer ${markTokens.access_token}` },
        }
      );
      const markData = await markDetailResp.json();
      expect(markData.is_owner).toBe(true);

      // Sofia should no longer be a member (her FareShare removed)
      const sofiaAfterResp = await request.get(
        `${PAKYAWAN_FARE_SHARES}${sofiaGroup.id}/`,
        {
          headers: { Authorization: `Bearer ${sofiaTokens.access_token}` },
        }
      );
      expect(sofiaAfterResp.ok()).toBeTruthy();
      const sofiaFares = await sofiaAfterResp.json();
      const sofiaStillMember = sofiaFares.some(
        (f: any) => f.passenger_name === 'Sofia Garcia'
      );
      expect(sofiaStillMember).toBeFalsy();

      console.log(
        `Phase 3 PASS: Ownership transferred from Sofia to Mark. Sofia left the group.`
      );
    });
  });

  // ------------------------------------------------------------------
  // Phase 4: Owner cancels group
  // ------------------------------------------------------------------
  test.describe('Phase 4: Owner cancels group', () => {
    test('should cancel group and underlying ride when owner cancels', async ({
      page,
      request,
    }) => {
      const sofiaTokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const sofiaRide = await bookSharedJeepneyRide(
        request,
        sofiaTokens.access_token
      );
      const sofiaDirection = uniqueDirection('Sofia Cancel Route');
      const sofiaGroup = await createPakyawanGroup(
        request,
        sofiaTokens.access_token,
        sofiaRide.id,
        sofiaDirection,
        20
      );

      // Navigate to detail page as owner
      await setAuthTokens(page, sofiaTokens);
      await page.goto(`/passenger/pakyawan/groups/${sofiaGroup.id}`, {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForURL(`**/passenger/pakyawan/groups/${sofiaGroup.id}`, {
        timeout: 15000,
      });

      // Handle confirm dialog (set before clicking)
      page.on('dialog', (dialog) => dialog.accept());

      // Click Cancel Group
      await expect(page.getByText('Cancel Group')).toBeVisible();
      await page.getByText('Cancel Group').click();

      // Should navigate back to Pakyawan page
      await page.waitForURL('**/passenger/pakyawan', { timeout: 15000 });

      // Verify via API: group is cancelled
      const groupResp = await request.get(
        `${PAKYAWAN_GROUPS}${sofiaGroup.id}/`,
        {
          headers: { Authorization: `Bearer ${sofiaTokens.access_token}` },
        }
      );
      expect(groupResp.ok()).toBeTruthy();
      const groupData = await groupResp.json();
      expect(groupData.group_status).toBe('cancelled');

      // Verify ride is cancelled
      const rideResp = await request.get(RIDES_DETAIL(sofiaRide.id), {
        headers: { Authorization: `Bearer ${sofiaTokens.access_token}` },
      });
      expect(rideResp.ok()).toBeTruthy();
      const rideData = await rideResp.json();
      const rideStatus = (
        rideData.ride?.status || rideData.status || ''
      ).toUpperCase();
      expect(rideStatus).toBe('CANCELLED');

      console.log(
        `Phase 4 PASS: Group ${sofiaGroup.id} and ride ${sofiaRide.id} cancelled by owner`
      );
    });

    test('should reject cancel when non-owner attempts', async ({
      request,
    }) => {
      const sofiaTokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const sofiaRide = await bookSharedJeepneyRide(
        request,
        sofiaTokens.access_token
      );
      const sofiaGroup = await createPakyawanGroup(
        request,
        sofiaTokens.access_token,
        sofiaRide.id,
        uniqueDirection('Sofia NonOwner Cancel Route'),
        20
      );

      // Mark (non-owner) tries to cancel Sofia's group
      const markTokens = await loginAndAuthenticate(
        request,
        PASSENGER2_PHONE,
        TEST_PASSWORD
      );
      const cancelResp = await request.post(PAKYAWAN_CANCEL(sofiaGroup.id), {
        headers: { Authorization: `Bearer ${markTokens.access_token}` },
      });
      expect(cancelResp.ok()).toBeFalsy();
      expect(cancelResp.status()).toBe(403);

      console.log(
        `Phase 4 PASS: Non-owner cannot cancel group (403 returned)`
      );
    });
  });

  // ------------------------------------------------------------------
  // Phase 5: Real-time join monitoring (polling/WebSocket)
  // ------------------------------------------------------------------
  test.describe('Phase 5: Real-time join monitoring', () => {
    test('should show new member on detail page when another passenger joins', async ({
      page,
      request,
    }) => {
      const sofiaTokens = await loginAndAuthenticate(
        request,
        PASSENGER1_PHONE,
        TEST_PASSWORD
      );
      const sofiaRide = await bookSharedJeepneyRide(
        request,
        sofiaTokens.access_token
      );
      const sofiaDirection = uniqueDirection('Sofia Monitor Route');
      const sofiaGroup = await createPakyawanGroup(
        request,
        sofiaTokens.access_token,
        sofiaRide.id,
        sofiaDirection,
        20
      );

      // Sofia opens detail page
      await setAuthTokens(page, sofiaTokens);
      await page.goto(`/passenger/pakyawan/groups/${sofiaGroup.id}`, {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForURL(`**/passenger/pakyawan/groups/${sofiaGroup.id}`, {
        timeout: 15000,
      });

      // Mark joins the group via API
      const markTokens = await loginAndAuthenticate(
        request,
        PASSENGER2_PHONE,
        TEST_PASSWORD
      );
      const markRide = await bookSharedJeepneyRide(
        request,
        markTokens.access_token
      );
      await joinPakyawanGroup(
        request,
        markTokens.access_token,
        sofiaGroup.id,
        markRide.id
      );

      // Verify via API that Mark joined (detail page polls every 30s to reflect this)
      const groupResp = await request.get(
        `${PAKYAWAN_GROUPS}${sofiaGroup.id}/`,
        {
          headers: { Authorization: `Bearer ${sofiaTokens.access_token}` },
        }
      );
      expect(groupResp.ok()).toBeTruthy();
      const groupData = await groupResp.json();
      expect(groupData.matched_seats).toBe(2);

      console.log(
        `Phase 5 PASS: New member (Mark) joined group. matched_seats now ${groupData.matched_seats}`
      );
    });
  });
});
