// Phase 4: LGU Officer Dashboard Enhancement - Resubmission Count Tracking & Driver Alerts
// Tests that resubmission_count increments on each document resubmission and driver alerts show.
//
// Strategy (hybrid API + Browser UI):
//   Phase A (API): Register driver -> verify OTP -> submit accreditation WITH documents
//                   Register LGU officer -> verify OTP -> create profile -> promote to staff
//                   LGU officer rejects a document via API
//   Phase B (UI):  Inject driver token -> /driver/accreditation -> view rejected docs
//                   Verify no resubmission count badge when count=0 (badge only shows when >0)
//                   Resubmit via API -> count increments to 1, status becomes pending
//                   Reject again via LGU API -> status back to rejected, count stays 1
//                   Navigate to UI -> verify count badge shows 1
//                   Resubmit again via API -> count increments to 2
//                   Reject again via LGU API -> status back to rejected, count stays 2
//                   Navigate to UI -> verify count badge shows 2
//
// Note: The AccreditationStatusPage only shows rejected documents (status === 'rejected').
// After resubmission the document becomes 'pending' and disappears from the UI list,
// so UI badge verification is done after re-rejection (when count is visible again).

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
  resubmitDocument,
} from './fixtures';

function generateTestDriver() {
  const suffix = Date.now().toString().slice(-7);
  return {
    phone: `+63917${suffix}`,
    fullName: `Test Driver ${suffix}`,
    password: 'TestPass123!',
    email: `driver${suffix}@test.com`,
    user_role: 'driver' as const,
  };
}

function generateTestLGUOfficer() {
  const suffix = Date.now().toString().slice(-7);
  return {
    phone: `+63918${suffix}`,
    fullName: `Test LGU Officer ${suffix}`,
    password: 'TestPass123!',
    email: `lgu${suffix}@test.com`,
    user_role: 'lgu_officer' as const,
  };
}

test.describe.configure({ mode: 'serial' });
test.setTimeout(180000);

test.describe('Phase 4: Document Resubmission Count Tracking & Driver Alerts', () => {
  let driver: ReturnType<typeof generateTestDriver>;
  let driverToken: string;
  let lguOfficer: ReturnType<typeof generateTestLGUOfficer>;
  let lguToken: string;
  let rejectedDocId: string;

  // ============================================================
  // Phase A: API Setup (runs once before all UI tests)
  // ============================================================
  test.beforeAll(async ({ request }) => {
    driver = generateTestDriver();
    lguOfficer = generateTestLGUOfficer();
    console.log(`\n=== Phase 4: Resubmission Count Tracking ===\nDriver Phone: ${driver.phone}\nLGU Officer Phone: ${lguOfficer.phone}\n`);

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
      ],
    });
    expect(appResponse.ok()).toBeTruthy();
    const appBody = await appResponse.json();
    expect(appBody.success).toBe(true);
    expect(appBody.accreditation_id).toBeDefined();
    console.log(`  Accreditation submitted: ID=${appBody.accreditation_id}`);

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
    expect(licenseDoc.resubmission_count).toBe(0);
    rejectedDocId = licenseDoc.id;
    console.log(`  License document ID: ${rejectedDocId}, status: ${licenseDoc.status}, resubmission_count: ${licenseDoc.resubmission_count}`);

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
    expect(rejectedDoc).toBeDefined();
    expect(rejectedDoc.status).toBe('rejected');
    expect(rejectedDoc.notes).toContain('Document is blurry');
    expect(rejectedDoc.resubmission_count).toBe(0);
    console.log(`  ✅ Document status confirmed as "rejected", resubmission_count: ${rejectedDoc.resubmission_count}`);

    console.log('\n=== API Setup Complete ===\n');
  });

  // ============================================================
  // Phase B: Driver Document Resubmission Count (Browser UI)
  // ============================================================
  test.describe('Phase 4: Resubmission Count & Driver Alerts (Browser UI)', () => {
    test('should show resubmission count increment on each resubmission', async ({ page, request }) => {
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

      // Verify no resubmission count badge when count=0 (badge only renders when > 0)
      console.log('Step 4: Verifying no resubmission count badge when count is 0');
      const countBadge = page.locator('text=Resubmission Count');
      await expect(countBadge).toBeHidden({ timeout: 5000 });
      console.log('  ✅ No resubmission count badge when count is 0 (expected: badge only shows when count > 0)');

      // Verify Resubmit button is visible
      await expect(page.locator('button:has-text("Resubmit Document")')).toBeVisible({ timeout: 10000 });
      console.log('  ✅ Resubmit Document button visible');

      // Step 5: Resubmit the document via API (simulates file upload)
      console.log('Step 5: Resubmitting document via API (1st resubmission)');
      const formData = new FormData();
      const blob = new Blob(['resubmitted license document content v1'], { type: 'text/plain' });
      const file = new File([blob], 'driver_license_resubmitted_v1.txt', { type: 'text/plain' });
      formData.append('file', file);
      formData.append('notes', 'Re-uploaded with clearer copy as requested');

      const resubmitResponse = await resubmitDocument(request, token, rejectedDocId, formData);
      expect(resubmitResponse.ok()).toBeTruthy();
      const resubmitBody = await resubmitResponse.json();
      expect(resubmitBody.success).toBe(true);
      expect(resubmitBody.status).toBe('pending');
      expect(resubmitBody.resubmission_count).toBe(1);
      console.log(`  ✅ Document resubmitted via API, resubmission_count: ${resubmitBody.resubmission_count}`);

      // Step 6: Verify document status is back to pending with count=1 via API
      console.log('Step 6: Verifying document status is pending with resubmission_count=1 via API');
      const docsResponse = await request.get(`${API_BASE}/driver/documents/`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(docsResponse.ok()).toBeTruthy();
      const docsBody = await docsResponse.json();
      const docs = docsBody.results || docsBody;
      const resubmittedDoc = docs.find((d: any) => d.id === rejectedDocId);
      expect(resubmittedDoc).toBeDefined();
      expect(resubmittedDoc.status).toBe('pending');
      expect(resubmittedDoc.resubmission_count).toBe(1);
      console.log(`  ✅ Document status confirmed as "pending" with resubmission_count=1`);

      // Step 7: Reject the document again via LGU API so it reappears in UI with count=1
      console.log('Step 7: Rejecting document again via LGU API');
      const rejectResponse2 = await request.post(`${API_BASE}/driver/lgu/documents/${rejectedDocId}/reject/`, {
        headers: {
          Authorization: `Bearer ${lguToken}`,
          'Content-Type': 'application/json',
        },
        data: { notes: 'Still needs improvement, please re-upload again' },
      });
      expect(rejectResponse2.ok()).toBeTruthy();
      console.log('  ✅ Document rejected again');

      // Step 8: Navigate to accreditation page to verify count badge shows 1
      console.log('Step 8: Navigating to accreditation page to verify count badge');
      await page.goto('/driver/accreditation/status');
      await expect(page.locator('text=Loading accreditation...')).toBeHidden({ timeout: 30000 });
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(2000);

      await expect(page.locator('text=Resubmission Count')).toBeVisible({ timeout: 10000 });
      await expect(page.locator('text=1 time(s) resubmitted')).toBeVisible({ timeout: 10000 });
      console.log('  ✅ Resubmission count badge shows 1 time(s) resubmitted');

      // Step 9: Resubmit again via API (2nd resubmission)
      console.log('Step 9: Resubmitting document via API (2nd resubmission)');
      const formData2 = new FormData();
      const blob2 = new Blob(['resubmitted license document content v2'], { type: 'text/plain' });
      const file2 = new File([blob2], 'driver_license_resubmitted_v2.txt', { type: 'text/plain' });
      formData2.append('file', file2);
      formData2.append('notes', 'Re-uploaded again with better quality');

      const resubmitResponse2 = await resubmitDocument(request, token, rejectedDocId, formData2);
      expect(resubmitResponse2.ok()).toBeTruthy();
      const resubmitBody2 = await resubmitResponse2.json();
      expect(resubmitBody2.success).toBe(true);
      expect(resubmitBody2.status).toBe('pending');
      expect(resubmitBody2.resubmission_count).toBe(2);
      console.log(`  ✅ Document resubmitted again, resubmission_count: ${resubmitBody2.resubmission_count}`);

      // Step 10: Verify count is 2 via API
      console.log('Step 10: Verifying resubmission_count=2 via API');
      const docsResponse2 = await request.get(`${API_BASE}/driver/documents/`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const docsBody2 = await docsResponse2.json();
      const docs2 = docsBody2.results || docsBody2;
      const resubmittedDoc2 = docs2.find((d: any) => d.id === rejectedDocId);
      expect(resubmittedDoc2).toBeDefined();
      expect(resubmittedDoc2.status).toBe('pending');
      expect(resubmittedDoc2.resubmission_count).toBe(2);
      console.log(`  ✅ Document resubmission_count confirmed as 2 via API`);

      // Step 11: Reject again via LGU API so count=2 is visible in UI
      console.log('Step 11: Rejecting document again via LGU API');
      const rejectResponse3 = await request.post(`${API_BASE}/driver/lgu/documents/${rejectedDocId}/reject/`, {
        headers: {
          Authorization: `Bearer ${lguToken}`,
          'Content-Type': 'application/json',
        },
        data: { notes: 'Still not acceptable, please re-upload once more' },
      });
      expect(rejectResponse3.ok()).toBeTruthy();
      console.log('  ✅ Document rejected again');

      // Step 12: Navigate to accreditation page to verify count badge shows 2
      console.log('Step 12: Navigating to accreditation page to verify count badge=2');
      await page.goto('/driver/accreditation/status');
      await expect(page.locator('text=Loading accreditation...')).toBeHidden({ timeout: 30000 });
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(2000);

      await expect(page.locator('text=Resubmission Count')).toBeVisible({ timeout: 10000 });
      await expect(page.locator('text=2 time(s) resubmitted')).toBeVisible({ timeout: 10000 });
      console.log('  ✅ Resubmission count badge shows 2 time(s) resubmitted');

      console.log('\n  ✅ Phase 4 resubmission count tracking test PASSED\n');
    });
  });
});
