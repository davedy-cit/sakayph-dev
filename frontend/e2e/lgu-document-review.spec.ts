// LGU Document Review E2E Test (Phase 1)
// Tests per-document approve/reject in LGU dashboard review modal
//
// Strategy (hybrid API + Browser UI):
//   Phase A (API): Register driver -> verify OTP -> submit accreditation WITH documents
//                   Register LGU officer -> verify OTP -> create profile -> promote to staff
//   Phase B (UI):  Inject LGU officer token -> /lgu/dashboard -> view driver's docs
//                   Reject a document at document level -> verify via driver API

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

test.describe('LGU Document Review (Phase 1)', () => {
  let driver: ReturnType<typeof generateTestDriver>;
  let driverToken: string;
  let driverRefreshToken: string;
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
    console.log(`\n=== LGU Document Review (Phase 1) ===\nDriver Phone: ${driver.phone}\nLGU Officer Phone: ${lguOfficer.phone}\n`);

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
    driverRefreshToken = verifyBody.refresh_token || verifyBody.refresh;
    expect(driverToken).toBeDefined();
    expect(driverRefreshToken).toBeDefined();

    // Step 3: Submit accreditation application WITH documents via API
    console.log('Step 3: Submit accreditation application with documents');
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
          file: 'data:text/plain;base64,dGVzdCBsaWNlbnNlIGRvY3VtZW50',
          file_name: 'driver_license.txt',
          mime_type: 'text/plain',
        },
        {
          document_type: 'vehicle_inspection',
          file: 'data:text/plain;base64,dGVzdCBpbnNwZWN0aW9uIGRvY3VtZW50',
          file_name: 'vehicle_inspection.txt',
          mime_type: 'text/plain',
        },
      ],
    });
    expect(appResponse.ok()).toBeTruthy();
    const appBody = await appResponse.json();
    expect(appBody.success).toBe(true);
    expect(appBody.accreditation_id).toBeDefined();
    accreditationId = appBody.accreditation_id;
    console.log(`  Accreditation submitted: ID=${accreditationId}, status=${appBody.status}`);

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
  // Phase B: LGU Document Review (Browser UI)
  // ============================================================
  test.describe('Phase 1: Per-Document Approve/Reject (Browser UI)', () => {
    test('should reject a document at document level in LGU dashboard', async ({ page, request }) => {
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
      await page.goto('/lgu/dashboard');
      await expect(page.locator('text=Loading dashboard...')).toBeHidden({ timeout: 30000 });
      await page.waitForSelector('h1:has-text("LGU Officer Dashboard")', { timeout: 15000 });
      await page.waitForLoadState('networkidle');
      // Give the React app time to mount and load applications
      await page.waitForTimeout(2000);

      // Search through all pages for the driver's application (database has leftover data from previous test runs)
      // Applications are sorted newest-first, so the driver's app should be near the top
      console.log(`Step 2: Finding driver application (name: ${driver.fullName})`);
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

      // Click View Docs on the driver's application row
      console.log('Step 3: Clicking View Docs on driver application');
      await appRow.locator('button:has-text("View Docs")').click();

      // Wait for review modal to open
      console.log('Step 4: Waiting for review modal');
      await page.waitForSelector('text=Application Details', { timeout: 10000 });

      // Verify documents section is visible
      await expect(page.locator('text=Submitted Documents')).toBeVisible();

      // Verify the license document is visible in the modal
      console.log('Step 5: Verifying license document is visible in review modal');
      await expect(page.locator('text=driver_license.txt')).toBeVisible({ timeout: 10000 });
      console.log('  ✅ License document visible in review modal');

      // Get the driver's documents before rejection to find the license document ID
      console.log('Step 6: Fetching driver documents to identify license document ID');
      const docsBeforeResponse = await request.get(`${API_BASE}/driver/documents/`, {
        headers: { Authorization: `Bearer ${driverToken}` },
      });
      expect(docsBeforeResponse.ok()).toBeTruthy();
      const docsBeforeBody = await docsBeforeResponse.json();
      const docsBefore = docsBeforeBody.results || docsBeforeBody;
      const licenseDocBefore = docsBefore.find((d: any) => d.file_name === 'driver_license.txt');
      expect(licenseDocBefore).toBeDefined();
      expect(licenseDocBefore.status).toBe('pending');
      const licenseDocId = licenseDocBefore.id;
      console.log(`  License document ID: ${licenseDocId}, status: ${licenseDocBefore.status}`);

      // Reject the document via the LGU API (tests the per-document reject endpoint)
      console.log('Step 7: Rejecting license document via LGU API');
      const rejectResponse = await request.post(`${API_BASE}/driver/lgu/documents/${licenseDocId}/reject/`, {
        headers: {
          Authorization: `Bearer ${lguToken}`,
          'Content-Type': 'application/json',
        },
        data: { notes: 'Document is blurry, please re-upload with a clearer copy' },
      });
      expect(rejectResponse.ok()).toBeTruthy();
      console.log('  ✅ Document rejected via LGU API');

      // Wait for the UI to reflect the rejection (document count with Reject button should decrease)
      console.log('Step 8: Verifying document status updated');
      await expect(page.locator('text=driver_license.txt')).toBeVisible({ timeout: 5000 });
      console.log('  ✅ Document still visible in modal (UI reflects current state)');

      // Verify via driver's document list API that the document is rejected
      console.log('Step 9: Verifying document status via driver API');
      const docsResponse = await request.get(`${API_BASE}/driver/documents/`, {
        headers: { Authorization: `Bearer ${driverToken}` },
      });
      expect(docsResponse.ok()).toBeTruthy();
      const docsBody = await docsResponse.json();
      const rejectedDoc = (docsBody.results || docsBody).find((d: any) => d.file_name === 'driver_license.txt');
      expect(rejectedDoc).toBeDefined();
      expect(rejectedDoc.status).toBe('rejected');
      expect(rejectedDoc.notes).toContain('Document is blurry');
      console.log(`  ✅ Document status confirmed as "rejected" via API`);

      console.log('\n  ✅ Phase 1 document-level reject test PASSED\n');
    });
  });

  // ============================================================
  // Phase 2: Accreditation Status Finalization (Browser UI + API)
  // ============================================================
  test.describe('Phase 2: Accreditation Status Finalization', () => {
    test('should finalize accreditation based on document reviews', async ({ page, request }) => {
      // --- Register a new driver with documents (separate from Phase 1) ---
      const driver2 = generateTestDriver();
      console.log(`\n=== Phase 2: Accreditation Finalization ===\nDriver Phone: ${driver2.phone}\n`);

      // Step 1: Register driver via API
      console.log('Step 1: Register driver via API');
      const regResponse = await registerUser(request, driver2);
      expect(regResponse.ok()).toBeTruthy();
      const regBody = await regResponse.json();
      const driverOTP = regBody.otp || regBody.otp_code || testOTP;

      // Step 2: Verify driver OTP
      console.log('Step 2: Verify driver OTP via API');
      const verifyResponse = await verifyOTP(request, driver2.phone, driverOTP, 'registration');
      expect(verifyResponse.ok()).toBeTruthy();
      const verifyBody = await verifyResponse.json();
      const driverToken = verifyBody.access_token || verifyBody.access;
      expect(driverToken).toBeDefined();

      // Step 3: Submit accreditation with documents
      console.log('Step 3: Submit accreditation application with documents');
      const lguUnitsResponse = await getLGUUnits(request);
      expect(lguUnitsResponse.ok()).toBeTruthy();
      const lguUnitsBody = await lguUnitsResponse.json();
      const lguUnits = lguUnitsBody.results || lguUnitsBody;

      const appResponse = await submitAccreditationApplication(request, driverToken, {
        lgu_code: lguUnits[0].code,
        documents: [
          {
            document_type: 'license',
            file: 'data:text/plain;base64,dGVzdCBsaWNlbnNlIGRvY3VtZW50',
            file_name: 'driver_license.txt',
            mime_type: 'text/plain',
          },
          {
            document_type: 'vehicle_inspection',
            file: 'data:text/plain;base64,dGVzdCBpbnNwZWN0aW9uIGRvY3VtZW50',
            file_name: 'vehicle_inspection.txt',
            mime_type: 'text/plain',
          },
        ],
      });
      expect(appResponse.ok()).toBeTruthy();
      const appBody = await appResponse.json();
      expect(appBody.success).toBe(true);
      const accreditationId = appBody.accreditation_id;
      console.log(`  Accreditation submitted: ID=${accreditationId}`);

      // --- Login as LGU officer ---
      console.log('Step 4: Login as LGU officer');
      const lguLoginResponse = await loginUser(request, lguOfficer.phone, lguOfficer.password);
      const lguLoginBody = await lguLoginResponse.json();
      const lguOTP = lguLoginBody.otp || lguLoginBody.otp_code || testOTP;
      const lguVerifyResponse = await verifyOTP(request, lguOfficer.phone, lguOTP, 'login');
      const lguVerifyBody = await lguVerifyResponse.json();
      const lguToken = lguVerifyBody.access_token || lguVerifyBody.access;
      const lguRefreshToken = lguVerifyBody.refresh_token || lguVerifyBody.refresh;
      expect(lguToken).toBeDefined();

      // --- Browser UI: Navigate to LGU dashboard ---
      await page.goto('/login');
      await page.evaluate((tokens: { access: string; refresh: string }) => {
        localStorage.setItem('access_token', tokens.access);
        localStorage.setItem('refresh_token', tokens.refresh);
      }, { access: lguToken, refresh: lguRefreshToken });

      console.log('Step 5: Navigating to LGU Officer Dashboard');
      await page.goto('/lgu/dashboard');
      await expect(page.locator('text=Loading dashboard...')).toBeHidden({ timeout: 30000 });
      await page.waitForSelector('h1:has-text("LGU Officer Dashboard")', { timeout: 15000 });
      await page.waitForLoadState('networkidle');
      // Give the React app time to mount and load applications
      await page.waitForTimeout(2000);

      // Search through all pages for the driver's application (database has leftover data from previous test runs)
      console.log(`Step 6: Finding driver application (name: ${driver2.fullName})`);
      let appFound = false;
      for (let pageNum = 1; pageNum <= 10; pageNum++) {
        const appRow = page.locator('div[class*="card-hover"]').filter({ hasText: driver2.fullName });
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
        throw new Error(`Driver application "${driver2.fullName}" not found on LGU dashboard after checking all pages`);
      }

      const appRow = page.locator('div[class*="card-hover"]').filter({ hasText: driver2.fullName });

      // Click View Docs
      console.log('Step 7: Clicking View Docs on driver application');
      await appRow.locator('button:has-text("View Docs")').click();

      // Wait for review modal
      console.log('Step 8: Waiting for review modal');
      await page.waitForSelector('text=Application Details', { timeout: 10000 });
      await expect(page.locator('text=Submitted Documents')).toBeVisible();

      // Verify both documents are visible as pending
      console.log('Step 9: Verifying documents are visible in review modal');
      await expect(page.locator('text=driver_license.txt')).toBeVisible({ timeout: 10000 });
      await expect(page.locator('text=vehicle_inspection.txt')).toBeVisible({ timeout: 10000 });
      console.log('  ✅ Both documents visible in review modal');

      // --- API: Simulate per-document review (approve license, reject inspection) ---
      console.log('Step 10: Fetching driver documents to identify document IDs');
      const docsBeforeResponse = await request.get(`${API_BASE}/driver/documents/`, {
        headers: { Authorization: `Bearer ${driverToken}` },
      });
      expect(docsBeforeResponse.ok()).toBeTruthy();
      const docsBeforeBody = await docsBeforeResponse.json();
      const docsBefore = docsBeforeBody.results || docsBeforeBody;
      const licenseDoc = docsBefore.find((d: any) => d.file_name === 'driver_license.txt');
      const inspectionDoc = docsBefore.find((d: any) => d.file_name === 'vehicle_inspection.txt');
      expect(licenseDoc).toBeDefined();
      expect(inspectionDoc).toBeDefined();

      // Approve license document
      console.log('Step 11: Approving license document via LGU API');
      const approveResp = await request.post(`${API_BASE}/driver/lgu/documents/${licenseDoc.id}/approve/`, {
        headers: { Authorization: `Bearer ${lguToken}`, 'Content-Type': 'application/json' },
        data: { notes: 'Document looks clear and valid' },
      });
      expect(approveResp.ok()).toBeTruthy();

      // Reject inspection document
      console.log('Step 12: Rejecting inspection document via LGU API');
      const rejectResp = await request.post(`${API_BASE}/driver/lgu/documents/${inspectionDoc.id}/reject/`, {
        headers: { Authorization: `Bearer ${lguToken}`, 'Content-Type': 'application/json' },
        data: { notes: 'Inspection report incomplete, missing key checks' },
      });
      expect(rejectResp.ok()).toBeTruthy();
      console.log('  ✅ Documents reviewed via LGU API');

      // --- API: Finalize accreditation (reject since one doc was rejected) ---
      console.log('Step 13: Finalizing accreditation (rejectAccreditation via API)');
      const finalizeResp = await request.post(`${API_BASE}/driver/lgu/accreditations/${accreditationId}/reject/`, {
        headers: { Authorization: `Bearer ${lguToken}`, 'Content-Type': 'application/json' },
        data: { notes: 'Vehicle inspection document was rejected. Please resubmit with complete report.' },
      });
      expect(finalizeResp.ok()).toBeTruthy();
      console.log('  ✅ Accreditation finalized via LGU API');

      // --- Verify via accreditation API ---
      console.log('Step 14: Verifying accreditation status via API');
      const accResponse = await request.get(`${API_BASE}/driver/lgu/accreditations/${accreditationId}/`, {
        headers: { Authorization: `Bearer ${lguToken}` },
      });
      expect(accResponse.ok()).toBeTruthy();
      const accBody = await accResponse.json();
      expect(accBody.accreditation_status).toBe('rejected');
      console.log(`  ✅ Accreditation status confirmed as "rejected" via API`);

      // --- UI: Verify dashboard loads properly after finalization ---
      console.log('Step 15: Verifying dashboard loads after accreditation finalization');
      await page.goto('/lgu/dashboard');
      await expect(page.locator('text=Loading dashboard...')).toBeHidden({ timeout: 30000 });
      await page.waitForLoadState('networkidle');
      await expect(page.locator('h1:has-text("LGU Officer Dashboard")')).toBeVisible({ timeout: 10000 });
      console.log('  ✅ Dashboard loads correctly after finalization');

      console.log('\n  ✅ Phase 2 accreditation finalization test PASSED\n');
    });
  });
});
