// Driver Document Resubmission E2E Test (Phase 2)
// Tests document resubmission workflow on the driver side
//
// Strategy (hybrid API + Browser UI):
//   Phase A (API): Register driver -> verify OTP -> submit accreditation WITH documents
//                   Register LGU officer -> verify OTP -> create profile -> promote to staff
//                   LGU officer rejects a document
//   Phase B (UI):  Inject driver token -> /driver/accreditation -> view rejected docs
//                   Resubmit a rejected document -> verify via driver API

import { test, expect } from '@playwright/test';
import {
  API_AUTH,
  API_BASE,
  API_DRIVER,
  testOTP,
  registerUser,
  verifyOTP,
  submitAccreditationApplication,
  getLGUUnits,
  createLGUOfficerProfile,
  loginUser,
  promoteToStaff,
  resubmitDocument,
  getAccreditationStatus,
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

test.describe('Driver Document Resubmission (Phase 2)', () => {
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
    console.log(`\n=== Driver Document Resubmission (Phase 2) ===\nDriver Phone: ${driver.phone}\nLGU Officer Phone: ${lguOfficer.phone}\n`);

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

    // Step 6: LGU officer rejects a document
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

    // Reject the license document via LGU API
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
    expect(rejectedDoc.notes).toContain('Document is blurry');
    console.log(`  ✅ Document status confirmed as "rejected"`);

    console.log('\n=== API Setup Complete ===\n');
  });

  // ============================================================
  // Phase B: Driver Document Resubmission (Browser UI)
  // ============================================================
  test.describe('Phase 2: Document Resubmission (Browser UI)', () => {
    test('should resubmit a rejected document from the accreditation page', async ({ page, request }) => {
      // Get driver token via API
      const loginResponse = await loginUser(request, driver.phone, driver.password);
      const loginBody = await loginResponse.json();
      const otp = loginBody.otp || loginBody.otp_code || testOTP;
      const verifyResponse = await verifyOTP(request, driver.phone, otp, 'login');
      const verifyBody = await verifyResponse.json();
      const token = verifyBody.access_token || verifyBody.access;
      expect(token).toBeDefined();

      // Navigate to a same-origin page first (required for localStorage access)
      await page.goto('/login');

      // Inject driver token into browser storage
      await page.evaluate((tokens: { access: string; refresh: string }) => {
        localStorage.setItem('access_token', tokens.access);
        localStorage.setItem('refresh_token', tokens.refresh);
      }, { access: token, refresh: verifyBody.refresh_token || verifyBody.refresh });

      // Navigate to accreditation page
      console.log('Step 1: Navigating to Driver Accreditation Page');
      await page.goto('/driver/accreditation/status');
      await expect(page.locator('text=Loading accreditation...')).toBeHidden({ timeout: 30000 });
      await page.waitForSelector('h1:has-text("Accreditation Status")', { timeout: 15000 });
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(2000);

      // Verify Document Resubmission section is visible
      console.log('Step 2: Verifying Document Resubmission section');
      await expect(page.locator('text=Document Resubmission')).toBeVisible({ timeout: 10000 });
      console.log('  ✅ Document Resubmission section visible');

      // Verify the rejected document is shown
      console.log('Step 3: Verifying rejected document is visible');
      await expect(page.locator('text=driver_license.txt')).toBeVisible({ timeout: 10000 });
      console.log('  ✅ Rejected license document visible');

      // Verify rejection reason is shown
      await expect(page.locator('text=Document is blurry')).toBeVisible({ timeout: 10000 });
      console.log('  ✅ Rejection reason visible');

      // Verify Resubmit button is visible
      await expect(page.locator('button:has-text("Resubmit Document")')).toBeVisible({ timeout: 10000 });
      console.log('  ✅ Resubmit Document button visible');

      // Step 4: Resubmit the document via API (simulates file upload)
      console.log('Step 4: Resubmitting document via API');
      const formData = new FormData();
      const blob = new Blob(['resubmitted license document content'], { type: 'text/plain' });
      const file = new File([blob], 'driver_license_resubmitted.txt', { type: 'text/plain' });
      formData.append('file', file);
      formData.append('notes', 'Re-uploaded with clearer copy as requested');

      const resubmitResponse = await resubmitDocument(request, token, rejectedDocId, formData);
      expect(resubmitResponse.ok()).toBeTruthy();
      const resubmitBody = await resubmitResponse.json();
      expect(resubmitBody.success).toBe(true);
      expect(resubmitBody.status).toBe('pending');
      console.log('  ✅ Document resubmitted via API');

      // Step 5: Verify document status is back to pending
      console.log('Step 5: Verifying document status is back to pending');
      const docsResponse = await request.get(`${API_BASE}/driver/documents/`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(docsResponse.ok()).toBeTruthy();
      const docsBody = await docsResponse.json();
      const docs = docsBody.results || docsBody;
      const resubmittedDoc = docs.find((d: any) => d.id === rejectedDocId);
      expect(resubmittedDoc).toBeDefined();
      expect(resubmittedDoc.status).toBe('pending');
      console.log(`  ✅ Document status confirmed as "pending" after resubmission`);

      console.log('\n  ✅ Phase 2 document resubmission test PASSED\n');
    });
  });
});
