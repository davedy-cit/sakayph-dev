// Phase 3: LGU Document Resubmission Review E2E Test
// Completes the document resubmission lifecycle:
//   (1) LGU rejects document [Phase 1, done]
//   (2) Driver resubmits rejected document [Phase 2 driver side, done]
//   (3) LGU officer reviews resubmitted document [Phase 3, this test]
//
// Strategy (hybrid API + Browser UI):
//   Phase A (API): Register driver -> verify OTP -> submit accreditation WITH documents
//                   Register LGU officer -> verify OTP -> create profile -> promote to staff
//                   LGU officer rejects a document via API
//   Phase B (UI):  Inject LGU officer token -> /lgu/dashboard -> view driver's docs
//                   Verify rejected document is NOT in pending list
//   Phase C (API): Driver resubmits the rejected document via API
//   Phase D (UI):  Navigate back to LGU dashboard -> verify resubmitted doc shows as pending
//                   Approve the resubmitted document via UI
//   Phase E (API): Verify final document status via API

import { test, expect } from '@playwright/test';
import {
  API_BASE,
  API_AUTH,
  testOTP,
  registerUser,
  verifyOTP,
  submitAccreditationApplication,
  getLGUUnits,
  createLGUOfficerProfile,
  loginUser,
  promoteToStaff,
  resubmitDocument,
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

test.describe('LGU Document Resubmission Review (Phase 3)', () => {
  let driver: ReturnType<typeof generateTestDriver>;
  let driverToken: string;
  let lguOfficer: ReturnType<typeof generateTestLGUOfficer>;
  let lguToken: string;
  let accreditationId: string;
  let rejectedDocId: string;

  // ============================================================
  // Phase A: API Setup (runs once before all UI tests)
  // ============================================================
  test.beforeAll(async ({ request }) => {
    driver = generateTestDriver();
    lguOfficer = generateTestLGUOfficer();
    console.log(`\n=== LGU Document Resubmission Review (Phase 3) ===\nDriver Phone: ${driver.phone}\nLGU Officer Phone: ${lguOfficer.phone}\n`);

    // Step 1: Register driver via API
    console.log('Step 1: Register driver via API');
    const regResponse = await registerUser(request, driver);
    expect(regResponse.ok()).toBeTruthy();
    const regBody = await regResponse.json();
    const driverOTP = regBody.otp || regBody.otp_code || testOTP;

    // Step 2: Verify driver OTP
    console.log('Step 2: Verify driver OTP via API');
    const verifyResponse = await verifyOTP(request, driver.phone, driverOTP, 'registration');
    expect(verifyResponse.ok()).toBeTruthy();
    const verifyBody = await verifyResponse.json();
    driverToken = verifyBody.access_token || verifyBody.access;
    expect(driverToken).toBeDefined();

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

    // Ensure LGUOfficerProfile is linked
    if (lguUser.id && lguUnits[0].id) {
      const profileResponse = await createLGUOfficerProfile(request, lguUser.id, lguUnits[0].id);
      if (profileResponse.ok()) {
        console.log('  LGUOfficerProfile linked');
      }
    }

    // Promote to staff
    if (lguUser.id) {
      const staffResponse = await promoteToStaff(request, lguUser.id);
      if (staffResponse.ok()) {
        console.log('  LGU Officer promoted to staff');
      }
    }

    // Step 5: Login as LGU officer
    console.log('Step 5: Login as LGU officer');
    const lguLoginResponse = await loginUser(request, lguOfficer.phone, lguOfficer.password);
    const lguLoginBody = await lguLoginResponse.json();
    const lguOTP = lguLoginBody.otp || lguLoginBody.otp_code || testOTP;
    const lguLoginVerifyResp = await verifyOTP(request, lguOfficer.phone, lguOTP, 'login');
    const lguLoginVerifyBody = await lguLoginVerifyResp.json();
    lguToken = lguLoginVerifyBody.access_token || lguLoginVerifyBody.access;
    expect(lguToken).toBeDefined();

    // Step 6: Fetch driver documents to identify document IDs
    console.log('Step 6: Fetching driver documents to identify document IDs');
    const docsBeforeResponse = await request.get(`${API_BASE}/driver/documents/`, {
      headers: { Authorization: `Bearer ${driverToken}` },
    });
    expect(docsBeforeResponse.ok()).toBeTruthy();
    const docsBeforeBody = await docsBeforeResponse.json();
    const docsBefore = docsBeforeBody.results || docsBeforeBody;
    const licenseDoc = docsBefore.find((d: any) => d.file_name === 'driver_license.txt');
    expect(licenseDoc).toBeDefined();
    expect(licenseDoc.status).toBe('pending');
    rejectedDocId = licenseDoc.id;
    console.log(`  License document ID: ${rejectedDocId}, status: ${licenseDoc.status}`);

    // Step 7: LGU officer rejects a document via API
    console.log('Step 7: Rejecting license document via LGU API');
    const rejectResponse = await request.post(`${API_BASE}/driver/lgu/documents/${rejectedDocId}/reject/`, {
      headers: {
        Authorization: `Bearer ${lguToken}`,
        'Content-Type': 'application/json',
      },
      data: { notes: 'Document is blurry, please re-upload with a clearer copy' },
    });
    expect(rejectResponse.ok()).toBeTruthy();
    console.log('  ✅ Document rejected via LGU API');

    // Verify document status is rejected
    const docsAfterResponse = await request.get(`${API_BASE}/driver/documents/`, {
      headers: { Authorization: `Bearer ${driverToken}` },
    });
    const docsAfterBody = await docsAfterResponse.json();
    const docsAfter = docsAfterBody.results || docsAfterBody;
    const rejectedDoc = docsAfter.find((d: any) => d.id === rejectedDocId);
    expect(rejectedDoc.status).toBe('rejected');
    console.log('  ✅ Document status confirmed as "rejected"');

    console.log('\n=== API Setup Complete ===\n');
  });

  // ============================================================
  // Phase B, C, D, E: Browser UI + API test
  // ============================================================
  test.describe('Phase 3: Document Resubmission Review', () => {
    test('should review a driver resubmitted document in the LGU dashboard', async ({ page, request }) => {
      // Get LGU officer token via API (bypasses browser login flow)
      console.log('\n--- Phase B: LGU Dashboard UI Verification ---');
      const lguLoginResponse = await loginUser(request, lguOfficer.phone, lguOfficer.password);
      const lguLoginBody = await lguLoginResponse.json();
      const lguOTP = lguLoginBody.otp || lguLoginBody.otp_code || testOTP;
      const lguVerifyResponse = await verifyOTP(request, lguOfficer.phone, lguOTP, 'login');
      const lguVerifyBody = await lguVerifyResponse.json();
      const token = lguVerifyBody.access_token || lguVerifyBody.access;
      const refreshToken = lguVerifyBody.refresh_token || lguVerifyBody.refresh;
      expect(token).toBeDefined();

      // Navigate to a same-origin page first (required for localStorage access)
      await page.goto('/login');

      // Inject BOTH tokens into browser storage
      await page.evaluate((tokens: { access: string; refresh: string }) => {
        localStorage.setItem('access_token', tokens.access);
        localStorage.setItem('refresh_token', tokens.refresh);
      }, { access: token, refresh: refreshToken });

      // Navigate directly to LGU dashboard
      console.log('Step 1: Navigating to LGU Officer Dashboard');
      await page.goto('/lgu/dashboard');
      await expect(page.locator('text=Loading dashboard...')).toBeHidden({ timeout: 30000 });
      await page.waitForSelector('h1:has-text("LGU Officer Dashboard")', { timeout: 15000 });
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(2000);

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
      await expect(page.locator('text=Submitted Documents')).toBeVisible();

      // The rejected document should NOT appear in pending documents list
      console.log('Step 5: Verifying rejected document is not in pending documents list');
      const rejectedDocVisible = await page.locator('text=driver_license.txt').isVisible();
      expect(rejectedDocVisible).toBe(false);
      console.log('  ✅ Rejected document correctly NOT in pending documents list');

      // Close the modal by pressing Escape
      await page.keyboard.press('Escape');
      await page.waitForTimeout(1000);

      console.log('\n--- Phase C: Driver Resubmits Document (API) ---');

      // ============================================================
      // Phase C: Driver resubmits the document via API
      // ============================================================
      console.log('Step 6: Driver resubmits the rejected document via API');
      const driverLoginResponse = await loginUser(request, driver.phone, driver.password);
      const driverLoginBody = await driverLoginResponse.json();
      const driverOTP = driverLoginBody.otp || driverLoginBody.otp_code || testOTP;
      const driverVerifyResponse = await verifyOTP(request, driver.phone, driverOTP, 'login');
      const driverVerifyBody = await driverVerifyResponse.json();
      const driverToken = driverVerifyBody.access_token || driverVerifyBody.access;
      expect(driverToken).toBeDefined();

      const formData = new FormData();
      const blob = new Blob(['resubmitted license document content'], { type: 'text/plain' });
      const file = new File([blob], 'driver_license_resubmitted.txt', { type: 'text/plain' });
      formData.append('file', file);
      formData.append('notes', 'Re-uploaded with clearer copy as requested');

      const resubmitResponse = await resubmitDocument(request, driverToken, rejectedDocId, formData);
      expect(resubmitResponse.ok()).toBeTruthy();
      const resubmitBody = await resubmitResponse.json();
      expect(resubmitBody.success).toBe(true);
      expect(resubmitBody.status).toBe('pending');
      console.log('  ✅ Document resubmitted via API');

      // Verify document status is back to pending
      const docsResponse = await request.get(`${API_BASE}/driver/documents/`, {
        headers: { Authorization: `Bearer ${driverToken}` },
      });
      expect(docsResponse.ok()).toBeTruthy();
      const docsBody = await docsResponse.json();
      const docs = docsBody.results || docsBody;
      const resubmittedDoc = docs.find((d: any) => d.id === rejectedDocId);
      expect(resubmittedDoc).toBeDefined();
      expect(resubmittedDoc.status).toBe('pending');
      expect(resubmittedDoc.file_name).toBe('driver_license_resubmitted.txt');
      console.log('  ✅ Document status confirmed as "pending" after resubmission');

      console.log('\n--- Phase D: LGU Reviews Resubmitted Document (UI) ---');

      // ============================================================
      // Phase D: LGU officer reviews the resubmitted document via UI
      // ============================================================
      console.log('Step 7: Navigating back to LGU dashboard to review resubmitted document');
      await page.goto('/lgu/dashboard');
      await expect(page.locator('text=Loading dashboard...')).toBeHidden({ timeout: 30000 });
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(2000);

      // Search through all pages for the driver's application again
      console.log(`Step 8: Finding driver application (name: ${driver.fullName})`);
      let appFound2 = false;
      for (let pageNum = 1; pageNum <= 10; pageNum++) {
        const appRow2 = page.locator('div[class*="card-hover"]').filter({ hasText: driver.fullName });
        if (await appRow2.isVisible()) {
          appFound2 = true;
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
      if (!appFound2) {
        throw new Error(`Driver application "${driver.fullName}" not found on LGU dashboard after checking all pages`);
      }

      const appRow2 = page.locator('div[class*="card-hover"]').filter({ hasText: driver.fullName });

      // Click View Docs on the driver's application row
      console.log('Step 9: Clicking View Docs on driver application');
      await appRow2.locator('button:has-text("View Docs")').click();

      // Wait for review modal to open
      console.log('Step 10: Waiting for review modal');
      await page.waitForSelector('text=Application Details', { timeout: 10000 });
      await expect(page.locator('text=Submitted Documents')).toBeVisible();

      // Verify the resubmitted document is visible as pending
      console.log('Step 11: Verifying resubmitted document is visible as pending');
      await expect(page.locator('text=driver_license_resubmitted.txt')).toBeVisible({ timeout: 10000 });
      console.log('  ✅ Resubmitted document visible in review modal');

      // Set up dialog handler for the Approve button's window.prompt
      page.on('dialog', async (dialog) => {
        console.log(`  Dialog: ${dialog.message()}`);
        await dialog.accept('Resubmitted document looks clear and valid');
      });

      // Approve the resubmitted document (target the card containing the resubmitted file name)
      console.log('Step 12: Approving the resubmitted document via UI');
      await page.locator('div:has-text("driver_license_resubmitted.txt")').locator('button:has-text("Approve")').first().click();
      await page.waitForTimeout(3000);
      console.log('  ✅ Resubmitted document approved via UI');

      console.log('\n--- Phase E: Verify Final Status (API) ---');

      // ============================================================
      // Phase E: Verify final document status via API
      // ============================================================
      console.log('Step 13: Verifying final document status via API');
      const finalDocsResponse = await request.get(`${API_BASE}/driver/documents/`, {
        headers: { Authorization: `Bearer ${driverToken}` },
      });
      expect(finalDocsResponse.ok()).toBeTruthy();
      const finalDocsBody = await finalDocsResponse.json();
      const finalDocs = finalDocsBody.results || finalDocsBody;
      const finalDoc = finalDocs.find((d: any) => d.id === rejectedDocId);
      expect(finalDoc).toBeDefined();
      expect(finalDoc.status).toBe('approved');
      console.log(`  ✅ Document status confirmed as "approved" after LGU review`);

      console.log('\n  ✅ Phase 3 LGU document resubmission review test PASSED\n');
    });
  });
});
