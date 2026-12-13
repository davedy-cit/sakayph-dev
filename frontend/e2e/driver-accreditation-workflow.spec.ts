// Hybrid E2E test: Driver Accreditation Workflow
//
// Strategy (hybrid API + Browser UI):
//   Phase A (API): Register driver -> verify OTP -> submit accreditation application
//                   Register LGU officer -> verify OTP
//   Phase B (UI):  Inject LGU officer token -> /lgu/dashboard -> approve driver's application
//   Phase C (UI):  Inject driver token -> /driver/accreditation/status -> assert verified + badge
//   Phase D (API): Verify badge via public endpoint
//
// File uploads and the 6-step registration form are intentionally bypassed via API;
// only the UI flows that matter (LGU approval, driver status page) are tested in the browser.

import { test, expect } from '@playwright/test';
import {
  API_AUTH,
  testOTP,
  registerUser,
  verifyOTP,
  submitAccreditationApplication,
  getAccreditationStatus,
  getLGUUnits,
  createLGUOfficerProfile,
  loginUser,
  verifyBadgePublic,
  promoteToStaff,
} from './fixtures';

function generateTestDriver() {
  const suffix = Date.now().toString().slice(-7);
  return {
    phone: `0917${suffix}`,
    fullName: `Test Driver ${suffix}`,
    password: 'TestPass123!',
    email: `driver${suffix}@test.com`,
    user_role: 'driver' as const,
  };
}

function generateTestLGUOfficer() {
  const suffix = Date.now().toString().slice(-7);
  return {
    phone: `0918${suffix}`,
    fullName: `Test LGU Officer ${suffix}`,
    password: 'TestPass123!',
    email: `lgu${suffix}@test.com`,
    user_role: 'lgu_officer' as const,
  };
}

test.describe.configure({ mode: 'serial' });
test.setTimeout(180000);

test.describe('Driver Accreditation Workflow (Hybrid API+UI)', () => {
  let driver: ReturnType<typeof generateTestDriver>;
  let driverToken: string;
  let driverRefreshToken: string;
  let lguOfficer: ReturnType<typeof generateTestLGUOfficer>;
  let accreditationId: string;
  let badgeNumber: string;

  // ============================================================
  // Phase A: API Setup (runs once before all UI tests)
  // ============================================================
  test.beforeAll(async ({ request }) => {
    driver = generateTestDriver();
    lguOfficer = generateTestLGUOfficer();
    console.log(`\n=== Driver Accreditation Workflow (Hybrid) ===\nDriver Phone: ${driver.phone}\nLGU Officer Phone: ${lguOfficer.phone}\n`);

    // Step 1: Register driver via API
    console.log('Step 1: Register driver via API');
    const regResponse = await registerUser(request, driver);
    expect(regResponse.ok()).toBeTruthy();
    const regBody = await regResponse.json();
    expect(regBody.otp || regBody.otp_code).toBeDefined();
    const driverOTP = regBody.otp || regBody.otp_code || testOTP;

    // Step 2: Verify OTP to activate account
    console.log('Step 2: Verify driver OTP via API');
    const verifyResponse = await verifyOTP(request, driver.phone, driverOTP, 'registration');
    expect(verifyResponse.ok()).toBeTruthy();
    const verifyBody = await verifyResponse.json();
    driverToken = verifyBody.access_token || verifyBody.access;
    driverRefreshToken = verifyBody.refresh_token || verifyBody.refresh;
    expect(driverToken).toBeDefined();
    expect(driverRefreshToken).toBeDefined();

    // Step 3: Submit accreditation application via API (bypasses complex 6-step UI form)
    console.log('Step 3: Submit accreditation application via API');
    const lguUnitsResponse = await getLGUUnits(request);
    expect(lguUnitsResponse.ok()).toBeTruthy();
    const lguUnitsBody = await lguUnitsResponse.json();
    const lguUnits = lguUnitsBody.results || lguUnitsBody;
    expect(lguUnits.length).toBeGreaterThan(0);

    const appResponse = await submitAccreditationApplication(request, driverToken, {
      lgu_code: lguUnits[0].code,
    });
    expect(appResponse.ok()).toBeTruthy();
    const appBody = await appResponse.json();
    expect(appBody.success).toBe(true);
    expect(appBody.accreditation_id).toBeDefined();
    accreditationId = appBody.accreditation_id;
    console.log(`  Accreditation submitted: ID=${accreditationId}, status=${appBody.status}`);

    // Step 4: Register LGU officer via API with user_role='lgu_officer'
    console.log('Step 4: Register LGU officer via API');
    const lguRegResponse = await request.post(`${API_AUTH}/register/`, {
      data: {
        phone: lguOfficer.phone,
        full_name: lguOfficer.fullName,
        password: lguOfficer.password,
        password_confirm: lguOfficer.password,
        user_role: lguOfficer.user_role,
        lgu_unit: lguUnits[0].id,
      },
    });
    expect(lguRegResponse.ok()).toBeTruthy();
    const lguRegBody = await lguRegResponse.json();
    const lguOfficerOTP = lguRegBody.otp || lguRegBody.otp_code || testOTP;

    const lguOfficerVerifyResponse = await verifyOTP(request, lguOfficer.phone, lguOfficerOTP, 'registration');
    expect(lguOfficerVerifyResponse.ok()).toBeTruthy();
    const lguOfficerVerifyBody = await lguOfficerVerifyResponse.json();
    const lguUser = lguOfficerVerifyBody.user || lguOfficerVerifyBody;
    console.log(`  LGU Officer user: id=${lguUser.id}, role=${lguUser.user_role}, lgu_unit_id=${lguUser.lgu_unit_id}`);

    // Ensure LGUOfficerProfile is linked (test-only endpoint)
    if (lguUser.id && lguUnits[0].id) {
      const profileResponse = await createLGUOfficerProfile(request, lguUser.id, lguUnits[0].id);
      if (profileResponse.ok()) {
        console.log('  LGUOfficerProfile linked');
      } else {
        const profileBody = await profileResponse.json().catch(() => ({}));
        console.log(`  LGUOfficerProfile link failed: ${profileBody.error || profileResponse.status()}`);
      }
    }

    // Promote to staff so the LGU officer can see all accreditations
    // (bypasses LGU unit filtering in LGUAccreditationViewSet.get_queryset())
    if (lguUser.id) {
      const staffResponse = await promoteToStaff(request, lguUser.id);
      if (staffResponse.ok()) {
        console.log('  LGU Officer promoted to staff');
      } else {
        const staffBody = await staffResponse.json().catch(() => ({}));
        console.log(`  Promote to staff failed: ${staffBody.error || staffResponse.status()}`);
      }
    }

    console.log('\n=== API Setup Complete ===\n');
  });

  // ============================================================
  // Phase B: LGU Officer Approval (Browser UI)
  // ============================================================
  test.describe('Phase 1: LGU Officer Approval (Browser UI)', () => {
    test('should approve the driver accreditation application via LGU dashboard', async ({ page, request }) => {
      // Get LGU officer token via API (bypasses browser login flow)
      const lguLoginResponse = await loginUser(request, lguOfficer.phone, lguOfficer.password);
      const lguLoginBody = await lguLoginResponse.json();
      const lguOTP = lguLoginBody.otp || lguLoginBody.otp_code || testOTP;
      const lguVerifyResponse = await verifyOTP(request, lguOfficer.phone, lguOTP, 'login');
      const lguVerifyBody = await lguVerifyResponse.json();
      const lguToken = lguVerifyBody.access_token || lguVerifyBody.access;
      const lguRefreshToken = lguVerifyBody.refresh_token || lguVerifyBody.refresh;
      expect(lguToken).toBeDefined();
      expect(lguRefreshToken).toBeDefined();

      // Navigate to a same-origin page first (required for localStorage access)
      await page.goto('/login');

      // Inject BOTH tokens into browser storage. The API layer's initTokens()
      // (api.ts:63-71) requires BOTH access_token and refresh_token to set the
      // axios Authorization header; getAccessToken() reads the module variable,
      // not localStorage directly. Injecting only access_token leaves the header
      // unset, causing getProfile() to fail and the LGUOfficerRoute to redirect
      // to /login.
      await page.evaluate((tokens: { access: string; refresh: string }) => {
        localStorage.setItem('access_token', tokens.access);
        localStorage.setItem('refresh_token', tokens.refresh);
      }, { access: lguToken, refresh: lguRefreshToken });

      // Navigate directly to LGU dashboard (full page reload so initTokens()
      // re-runs and picks up both tokens from localStorage)
      console.log('Step 1: Navigating to LGU Officer Dashboard');
      await page.goto('/lgu/dashboard');
      console.log(`  URL after navigation: ${page.url()}`);
      await expect(page.locator('text=Loading dashboard...')).toBeHidden({ timeout: 30000 });

      await page.waitForSelector('h1:has-text("LGU Officer Dashboard")', { timeout: 15000 });

      // Wait for applications to load
      console.log('Step 2: Waiting for applications to load');
      await page.waitForLoadState('networkidle');

      // Find driver's application by searching through all pages (database has leftover data from previous test runs)
      console.log(`Step 3: Finding driver application (name: ${driver.fullName})`);
      let appFound = false;
      for (let pageNum = 1; pageNum <= 10; pageNum++) {
        const appRow = page.locator('div[class*="card-hover"]').filter({ hasText: driver.fullName });
        if (await appRow.isVisible()) {
          appFound = true;
          console.log(`  ✅ Driver application found on page ${pageNum}`);
          break;
        }
        // Try to go to next page
        const nextButton = page.locator('button:has-text("Next")');
        const isVisible = await nextButton.isVisible();
        if (!isVisible) {
          break; // No pagination (single page)
        }
        const isDisabled = await nextButton.isDisabled();
        if (isDisabled) {
          break; // Last page reached
        }
        await nextButton.click();
        await page.waitForTimeout(1500); // Wait for next page to load
      }
      if (!appFound) {
        throw new Error(`Driver application "${driver.fullName}" not found on LGU dashboard after checking all pages`);
      }

      const appRow = page.locator('div[class*="card-hover"]').filter({ hasText: driver.fullName });
      await expect(appRow).toBeVisible({ timeout: 15000 });
      console.log('  ✅ Driver application found in LGU dashboard');

      // Click Approve on the driver's application row
      console.log('Step 4: Clicking Approve on driver application');
      await appRow.locator('button:has-text("Approve")').first().click();

      // Wait for review modal to open
      console.log('Step 5: Waiting for review modal');
      await page.waitForSelector('text=Approve Application', { timeout: 10000 });

      // Click Approve in the modal (last "Approve" button in DOM = modal's submit)
      console.log('Step 6: Confirming approval in modal');
      const modalApproveBtn = page.locator('button:has-text("Approve")').last();
      await expect(modalApproveBtn).toBeVisible({ timeout: 10000 });
      await modalApproveBtn.click();

      // Wait for success toast
      console.log('Step 7: Waiting for approval confirmation');
      await page.waitForSelector('text=Application approved', { timeout: 15000 });
      console.log('  ✅ "Application approved" toast visible');

      // Verify via API that accreditation is now verified with badge_number
      console.log('Step 8: Verifying accreditation status via API');
      const statusResponse = await getAccreditationStatus(request, driverToken);
      expect(statusResponse.ok()).toBeTruthy();
      const statusBody = await statusResponse.json();
      expect(statusBody.accreditation_status).toBe('verified');
      expect(statusBody.badge_number).toBeDefined();
      badgeNumber = statusBody.badge_number;
      console.log(`  ✅ Driver accreditation verified: badge=${badgeNumber}`);
    });
  });

  // ============================================================
  // Phase C: Driver Accreditation Status (Browser UI)
  // ============================================================
  test.describe('Phase 2: Driver Accreditation Status (Browser UI)', () => {
    test('should show verified status with badge number and download button', async ({ page }) => {
      // Navigate to a same-origin page first (required for localStorage access)
      await page.goto('/login');

      // Inject BOTH driver tokens into browser storage (same initTokens() requirement as LGU dashboard)
      console.log('Step 1: Injecting driver auth token into browser storage');
      await page.evaluate((tokens: { access: string; refresh: string }) => {
        localStorage.setItem('access_token', tokens.access);
        localStorage.setItem('refresh_token', tokens.refresh);
      }, { access: driverToken, refresh: driverRefreshToken });

      // Step 2: Navigate to accreditation status page
      console.log('Step 2: Navigating to driver accreditation status page');
      await page.goto('/driver/accreditation/status');
      await page.waitForSelector('h1:has-text("Accreditation Status")', { timeout: 15000 });

      // Step 3: Wait for accreditation data to load
      console.log('Step 3: Waiting for accreditation data to load');
      await expect(page.locator('text=Loading accreditation...')).toBeHidden({ timeout: 15000 });
      await page.waitForTimeout(2000);

      // Step 4: Verify accreditation status is "verified"
      console.log('Step 4: Verifying accreditation status shows "Verified"');
      await expect(page.locator('text=Accreditation Verified')).toBeVisible({ timeout: 15000 });

      // Step 5: Verify badge number is displayed (not "Not issued")
      // "Badge Number" appears twice (AccreditationBadge + LGU Info InfoRow); use .first()
      console.log('Step 5: Verifying badge number is displayed');
      await expect(page.locator('text=Badge Number').first()).toBeVisible();
      await expect(page.locator('text="Not issued"')).not.toBeVisible();

      // Step 6: Verify download badge button
      console.log('Step 6: Verifying download badge button');
      await expect(page.locator('button:has-text("Download Badge")')).toBeVisible({ timeout: 10000 });

      console.log(`\n  ✅ Driver accreditation status: VERIFIED with badge ${badgeNumber}\n`);
    });

    test('should verify badge via public endpoint (API)', async ({ request }) => {
      if (!badgeNumber) {
        throw new Error('Badge number not available - previous test must pass first');
      }

      console.log(`Step 1: Verifying badge ${badgeNumber} via public API`);
      const verifyResponse = await verifyBadgePublic(request, badgeNumber);
      expect(verifyResponse.ok()).toBeTruthy();
      const verifyBody = await verifyResponse.json();
      expect(verifyBody.success).toBeTruthy();
      expect(verifyBody.verified).toBeTruthy();
      expect(verifyBody.badge_number).toBe(badgeNumber);
      console.log(`  ✅ Badge ${badgeNumber} verified publicly`);
    });
  });
});
