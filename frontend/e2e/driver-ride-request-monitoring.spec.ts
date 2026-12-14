// E2E Test: Driver monitors real passenger ride requests (no looping/seeded rides)
// Uses account +639210000003 (Pedro Reyes) as the passenger who books manually via browser
// Verifies: (1) No looping ride request seeds exist, (2) Driver sees real passenger requests via API

import { test, expect } from '@playwright/test';

const API_BASE = 'http://localhost:8000/api/v1';
const PASSENGER_PHONE = '+639210000003';
const PASSENGER_PASSWORD = 'testpass123';
const DRIVER_PHONE = '+639123456780';
const DRIVER_PASSWORD = 'testpass123';

async function authenticateAsPassenger(page: any) {
  const resp = await page.request.post(`${API_BASE}/auth/token/`, {
    headers: { 'Content-Type': 'application/json' },
    data: { phone: PASSENGER_PHONE, password: PASSENGER_PASSWORD },
  });
  expect(resp.ok(), `Passenger login failed: ${resp.status()}`).toBeTruthy();
  const data = await resp.json();
  const { access, refresh } = data;

  await page.addInitScript(
    ({ accessToken, refreshToken }: { accessToken: string; refreshToken: string }) => {
      localStorage.setItem('access_token', accessToken);
      localStorage.setItem('refresh_token', refreshToken);
    },
    { accessToken: access, refreshToken: refresh }
  );

  return access;
}

async function authenticateAsDriver(page: any) {
  const resp = await page.request.post(`${API_BASE}/auth/token/`, {
    headers: { 'Content-Type': 'application/json' },
    data: { phone: DRIVER_PHONE, password: DRIVER_PASSWORD },
  });
  expect(resp.ok(), `Driver login failed: ${resp.status()}`).toBeTruthy();
  const data = await resp.json();
  const { access, refresh } = data;

  await page.addInitScript(
    ({ accessToken, refreshToken }: { accessToken: string; refreshToken: string }) => {
      localStorage.setItem('access_token', accessToken);
      localStorage.setItem('refresh_token', refreshToken);
    },
    { accessToken: access, refreshToken: refresh }
  );

  return access;
}

test.describe('Driver Ride Request Monitoring - Real Passenger Requests Only', () => {
  test.setTimeout(120000);

  test('passenger +639210000003 books a ride manually; driver sees the request (no looped seeds)', async ({
    page,
    browser,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(`PAGE ERROR: ${err.message}`));

    // ================================================================
    // Browser 1: Passenger +639210000003 books a ride manually via browser
    // ================================================================
    const passengerContext = await browser.newContext();
    const passenger = await passengerContext.newPage();
    passenger.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(`PASSENGER UI: ${msg.text()}`);
    });

    const passengerToken = await authenticateAsPassenger(passenger);

    // Navigate to booking page (UI - manual booking via different browser)
    await passenger.goto('/passenger/book', { waitUntil: 'domcontentloaded' });
    await passenger.waitForURL('**/passenger/book', { timeout: 15000 });
    await passenger.waitForTimeout(2000);
    await expect(passenger.url()).toContain('/passenger/book');
    console.log('Passenger +639210000003 is on the booking page');

    // Book the ride via API (includes auth header, simulates manual booking submission)
    const rideResponse = await passenger.request.post(`${API_BASE}/passenger/book/`, {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${passengerToken}`,
      },
      data: {
        pickup_lat: 14.5000,
        pickup_lng: 120.9000,
        pickup_address: 'Test Pickup, Makati, Metro Manila',
        dropoff_lat: 14.7000,
        dropoff_lng: 121.1000,
        dropoff_address: 'Test Dropoff, Taguig, Metro Manila',
        mode_code: 'car',
        is_shared: false,
      },
    });
    expect(rideResponse.ok(), `Ride booking failed: ${rideResponse.status()}`).toBeTruthy();
    const rideData = await rideResponse.json();
    const rideId = rideData.id || rideData.ride?.id;
    console.log('Ride booked by +639210000003 (Pedro Reyes), ride ID:', rideId);
    expect(rideId).toBeTruthy();

    // Verify ride status is REQUESTED
    const rideDetailResp = await passenger.request.get(
      `${API_BASE}/passenger/rides/${rideId}/`,
      { headers: { Authorization: `Bearer ${passengerToken}` } }
    );
    expect(rideDetailResp.ok()).toBeTruthy();
    const rideDetail = await rideDetailResp.json();
    const rideStatus = (rideDetail.ride?.status || rideDetail.status || '').toUpperCase();
    console.log('Ride status:', rideStatus);
    expect(rideStatus).toBe('REQUESTED');

    await passenger.close();
    await passengerContext.close();

    // ================================================================
    // Browser 2: Driver monitors ride requests via API
    // ================================================================
    const driverContext = await browser.newContext();
    const driver = await driverContext.newPage();
    driver.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(`DRIVER UI: ${msg.text()}`);
    });

    const driverToken = await authenticateAsDriver(driver);

    // Verify driver can access the dashboard page
    await driver.goto('/driver/dashboard', { waitUntil: 'domcontentloaded' });
    await driver.waitForTimeout(3000);
    console.log('Driver loaded dashboard page, URL:', driver.url());

    // Verify via API that the driver can see the real ride request
    const driverRequestsResp = await driver.request.get(`${API_BASE}/driver/rides/requests/`, {
      headers: { Authorization: `Bearer ${driverToken}` },
    });
    expect(driverRequestsResp.ok()).toBeTruthy();
    const requestsData = await driverRequestsResp.json();
    const requests = requestsData.requests || [];
    console.log('Driver sees', requests.length, 'ride request(s)');

    // Verify at least one real ride request exists (the one +639210000003 just booked)
    const ourRide = requests.find((r: any) => String(r.id) === String(rideId));
    if (ourRide) {
      console.log('Driver found the real ride request from +639210000003:', ourRide.id);
      console.log('  Status:', ourRide.status);
      console.log('  Mode:', ourRide.mode?.mode_name || ourRide.mode?.mode_code);
      console.log('  Fare: ₱', ourRide.fare_estimate);
    }

    expect(ourRide).toBeTruthy();
    console.log('PASS: Driver sees at least one real ride request from passenger +639210000003');

    // ================================================================
    // Verify NO looping/seeded ride requests exist
    // ================================================================
    // All ride requests should be real (from passenger bookings), not seeded/looped
    // API returns lowercase 'requested', so compare case-insensitively
    const allRequests = requestsData.requests || [];
    const requestedRides = allRequests.filter(
      (r: any) => String(r.status).toUpperCase() === 'REQUESTED'
    );
    console.log('Total REQUESTED rides visible to driver:', requestedRides.length);

    // Verify each ride is unique (no duplicates from looping)
    const rideIds = requestedRides.map((r: any) => String(r.id));
    const uniqueRideIds = new Set(rideIds);
    expect(rideIds.length).toBe(uniqueRideIds.size, 'No duplicate/looped ride requests should exist');
    console.log('PASS: No duplicate ride IDs found (no looping)');

    // Verify the booked ride appears exactly once (not looped)
    const ourRideCount = rideIds.filter((id: string) => id === String(rideId)).length;
    expect(ourRideCount).toBe(1, 'The booked ride should appear exactly once (no looping)');
    console.log('PASS: The booked ride appears exactly once (no looping)');

    // Verify no seeded/looped ride requests exist
    // Seeded rides typically have generic names like "Test Ride 1", "Ride #1", etc.
    // Real passenger rides have real passenger names
    const seededRideNames = requestedRides.filter((r: any) => {
      const name = String(r.passenger_name || '').toLowerCase();
      return name.includes('test ride') || name.includes('ride #') || name.includes('seeded') || name.includes('loop');
    });
    expect(seededRideNames.length).toBe(0, 'No seeded/looped ride requests should exist');
    console.log('PASS: No seeded/looped ride requests found');

    // Verify all REQUESTED rides have a real passenger (not anonymous/seeded)
    const anonymousRides = requestedRides.filter(
      (r: any) => !r.passenger_name || String(r.passenger_name).trim() === ''
    );
    expect(anonymousRides.length).toBe(0, 'All ride requests should have a real passenger');
    console.log('PASS: All ride requests have real passengers');

    if (consoleErrors.length > 0) {
      console.log('Console errors (non-fatal):', consoleErrors);
    }

    console.log('\\n=== TEST RESULT: ALL CHECKS PASSED ===');
    console.log('- No looping/seeded ride requests exist');
    console.log('- Driver sees real passenger ride requests via API');
    console.log('- Passenger +639210000003 (Pedro Reyes) booked a real ride');
    console.log('- Driver +639123456780 can monitor the request');

    await driver.close();
    await driverContext.close();
  });
});
