// LGU Document Image View E2E Test
// Tests that LGU officers can view submitted document images inline via the
// viewer modal added to DocumentReviewList.
//
// Strategy (hybrid API + Browser UI):
//   Phase A (API): Register driver -> verify OTP -> submit accreditation WITH image document
//                   Register LGU officer -> verify OTP -> create profile -> promote to staff
//   Phase B (UI):  Inject LGU officer token -> /lgu/dashboard -> view driver's docs
//                   Click "View" on image document -> verify inline viewer opens with image

import { test, expect } from '@playwright/test';
import {
  API_AUTH,
  API_BASE,
  testOTP,
  registerUser,
  verifyOTP,
  submitAccreditationApplication,
  getLGUUnits,
  createLGUOfficerProfile,
  loginUser,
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

test.describe('LGU Document Image View', () => {
  let driver: ReturnType<typeof generateTestDriver>;
  let driverToken: string;
  let lguOfficer: ReturnType<typeof generateTestLGUOfficer>;
  let lguToken: string;
  let lguRefreshToken: string;
  let accreditationId: string;

  // ============================================================
  // Phase A: API Setup (runs once before all UI tests)
  // ============================================================
  test.beforeAll(async ({ request }) => {
    driver = generateTestDriver();
    lguOfficer = generateTestLGUOfficer();
    console.log(`\n=== LGU Document Image View ===\nDriver Phone: ${driver.phone}\nLGU Officer Phone: ${lguOfficer.phone}\n`);

    // Step 1: Register driver via API
    console.log('Step 1: Register driver via API');
    const regResponse = await registerUser(request, driver);
    expect(regResponse.ok()).toBeTruthy();
    const regBody = await regResponse.json();
    const driverOTP = regBody.otp || regBody.otp_code || testOTP;

    // Step 2: Verify driver OTP to activate account
    console.log('Step 2: Verify driver OTP via API');
    const verifyResponse = await verifyOTP(request, driver.phone, driverOTP, 'registration');
    expect(verifyResponse.ok()).toBeTruthy();
    const verifyBody = await verifyResponse.json();
    driverToken = verifyBody.access_token || verifyBody.access;
    expect(driverToken).toBeDefined();

    // Step 3: Submit accreditation application WITH an IMAGE document
    console.log('Step 3: Submit accreditation application with image document');
    const lguUnitsResponse = await getLGUUnits(request);
    expect(lguUnitsResponse.ok()).toBeTruthy();
    const lguUnitsBody = await lguUnitsResponse.json();
    const lguUnits = lguUnitsBody.results || lguUnitsBody;
    expect(lguUnits.length).toBeGreaterThan(0);

    const appResponse = await submitAccreditationApplication(request, driverToken, {
      lgu_code: lguUnits[0].code,
      documents: [
        {
          document_type: 'license',
          // Valid 1x1 PNG image (base64-encoded)
          file: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
          file_name: 'driver_license.png',
          mime_type: 'image/png',
        },
      ],
    });
    expect(appResponse.ok()).toBeTruthy();
    const appBody = await appResponse.json();
    expect(appBody.success).toBe(true);
    expect(appBody.accreditation_id).toBeDefined();
    accreditationId = appBody.accreditation_id;
    console.log(`  Accreditation submitted: ID=${accreditationId}`);

    // Step 4: Register LGU officer via API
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

    const lguVerifyResponse = await verifyOTP(request, lguOfficer.phone, lguOfficerOTP, 'registration');
    expect(lguVerifyResponse.ok()).toBeTruthy();
    const lguVerifyBody = await lguVerifyResponse.json();
    const lguUser = lguVerifyBody.user || lguVerifyBody;
    console.log(`  LGU Officer user: id=${lguUser.id}, role=${lguUser.user_role}`);

    // Ensure LGUOfficerProfile is linked (test-only endpoint)
    if (lguUser.id && lguUnits[0].id) {
      const profileResponse = await createLGUOfficerProfile(request, lguUser.id, lguUnits[0].id);
      if (profileResponse.ok()) {
        console.log('  LGUOfficerProfile linked');
      }
    }

    // Promote to staff so the LGU officer can see all accreditations
    if (lguUser.id) {
      const staffResponse = await promoteToStaff(request, lguUser.id);
      if (staffResponse.ok()) {
        console.log('  LGU Officer promoted to staff');
      }
    }

    console.log('\n=== API Setup Complete ===\n');
  });

  // ============================================================
  // Phase B: LGU Document Image View (Browser UI)
  // ============================================================
  test.describe('Image Viewer in Review Modal', () => {
    test('should display document image inline when View is clicked', async ({ page, request }) => {
      // Get LGU officer token via API (bypasses browser login flow)
      const lguLoginResponse = await loginUser(request, lguOfficer.phone, lguOfficer.password);
      const lguLoginBody = await lguLoginResponse.json();
      const lguOTP = lguLoginBody.otp || lguLoginBody.otp_code || testOTP;
      const lguVerifyResponse = await verifyOTP(request, lguOfficer.phone, lguOTP, 'login');
      const lguVerifyBody = await lguVerifyResponse.json();
      lguToken = lguVerifyBody.access_token || lguVerifyBody.access;
      lguRefreshToken = lguVerifyBody.refresh_token || lguVerifyBody.refresh;
      expect(lguToken).toBeDefined();
      expect(lguRefreshToken).toBeDefined();

      // Navigate to a same-origin page first (required for localStorage access)
      await page.goto('/login');

      // Inject BOTH tokens into browser storage
      await page.evaluate((tokens: { access: string; refresh: string }) => {
        localStorage.setItem('access_token', tokens.access);
        localStorage.setItem('refresh_token', tokens.refresh);
      }, { access: lguToken, refresh: lguRefreshToken });

      // Navigate directly to LGU dashboard
      console.log('Step 1: Navigating to LGU Officer Dashboard');
      await page.goto('/lgu/dashboard', { waitUntil: 'domcontentloaded' });
      console.log('  Step 1a: Page loaded');
      await expect(page.locator('text=Loading dashboard...')).toBeHidden({ timeout: 30000 });
      console.log('  Step 1b: Loading spinner hidden');
      await page.waitForSelector('h1:has-text("LGU Officer Dashboard")', { timeout: 15000 });
      console.log('  Step 1c: Dashboard heading visible');
      await page.waitForTimeout(2000);
      console.log('  Step 1d: Wait complete');

      // Search through all pages for the driver's application
      console.log(`Step 2: Finding driver application (name: ${driver.fullName})`);
      let appFound = false;
      for (let pageNum = 1; pageNum <= 10; pageNum++) {
        const appRow = page.locator('div[class*="card-hover"]').filter({ hasText: driver.fullName });
        if (await appRow.isVisible()) {
          appFound = true;
          console.log(`  ✅ Driver application found on page ${pageNum}`);
          break;
        }
        const nextButton = page.locator('button:has-text("Next")');
        const isVisible = await nextButton.isVisible();
        if (!isVisible) break;
        const isDisabled = await nextButton.isDisabled();
        if (isDisabled) break;
        await nextButton.click();
        await page.waitForTimeout(1500);
      }
      if (!appFound) {
        throw new Error(`Driver application "${driver.fullName}" not found on LGU dashboard after checking all pages`);
      }

      const appRow = page.locator('div[class*="card-hover"]').filter({ hasText: driver.fullName });

      // Click View Docs on the driver's application row
      console.log('Step 3: Clicking View Docs on driver application');
      await appRow.locator('button:has-text("View Docs")').click();

      // Wait for review modal to open
      console.log('Step 4: Waiting for review modal');
      await page.waitForSelector('text=Application Details', { timeout: 10000 });
      console.log('  Step 4a: Application Details visible');
      await expect(page.locator('text=Submitted Documents')).toBeVisible();
      console.log('  Step 4b: Submitted Documents visible');

      // Verify the image document is visible in the modal
      console.log('Step 5: Verifying image document is visible in review modal');
      await expect(page.locator('text=driver_license.png')).toBeVisible({ timeout: 10000 });
      console.log('  ✅ Image document visible in review modal');

      // Click View button on the image document card to open inline image viewer
      console.log('Step 6: Clicking View button to open inline image viewer');
      await page
        .locator('div.shadow-card')
        .filter({ hasText: 'driver_license.png' })
        .locator('button:has-text("View")')
        .first()
        .click();
      console.log('  Step 6a: View button clicked');

      // Verify inline viewer modal opens with image
      console.log('Step 7: Verifying inline image viewer opens');
      await page.waitForTimeout(1000); // Give React time to mount the Modal
      console.log('  Step 7a: Wait complete');

      // Check that an img element with the document's file_url is present
      const imgElement = page.locator('img[src*="driver_license.png"]');
      await expect(imgElement).toBeVisible({ timeout: 5000 });
      console.log('  ✅ Inline image viewer opened with document image');

      console.log('\n  ✅ LGU document image view test PASSED\n');
    });
  });
});
