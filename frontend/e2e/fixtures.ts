import { test as base, Page, APIRequestContext } from '@playwright/test';

// Test data fixtures
export const testDriver = {
  phone: '09171234567',
  fullName: 'Juan Dela Cruz',
  password: 'TestPass123!',
  licenseNumber: 'N12-34-567890',
  email: 'juan.delacruz@test.com',
};

// Test LGU Officer superuser (created via manage.py)
export const testLGUOfficer = {
  phone: '09170000001',
  fullName: 'Test LGU Officer',
  password: 'TestPass123!',
  email: 'lgu.officer@test.com',
};

export const testPassenger = {
  phone: '09175551234',
  fullName: 'Ana Reyes',
  password: 'PassPass123!',
  email: 'ana.reyes@test.com',
};

export const testOTP = '123456';

// API endpoints
export const API_BASE = 'http://localhost:8000/api/v1';
export const API_AUTH = `${API_BASE}/auth`;
export const API_DRIVER = `${API_BASE}/driver`;
export const API_LGU = `${API_DRIVER}/lgu`;  // LGU endpoints are under driver app
export const API_MAPS = `${API_BASE}/maps`;

// Helper functions
export async function registerUser(request: APIRequestContext, userData: typeof testDriver) {
  const response = await request.post(`${API_AUTH}/register/`, {
    data: {
      phone: userData.phone,
      full_name: userData.fullName,
      password: userData.password,
      password_confirm: userData.password,
      user_role: userData.user_role || 'driver',
    },
  });
  return response;
}

export async function loginUser(request: APIRequestContext, phone: string, password: string) {
  const response = await request.post(`${API_AUTH}/login/`, {
    data: { phone, password },
  });
  return response;
}

export async function verifyOTP(request: APIRequestContext, phone: string, otp: string, purpose: 'registration' | 'login' = 'registration') {
  const response = await request.post(`${API_AUTH}/otp/verify/`, {
    data: { phone, code: otp, purpose },
  });
  return response;
}

export async function getAuthToken(request: APIRequestContext, phone: string, password: string) {
  // Step 1: Login to get OTP
  const loginResponse = await loginUser(request, phone, password);
  const loginData = await loginResponse.json();

  if (!loginResponse.ok()) {
    throw new Error(`Login failed: ${JSON.stringify(loginData)}`);
  }

  // Step 2: Verify OTP to get tokens
  const otp = loginData.otp;
  if (!otp) {
    throw new Error('No OTP returned from login');
  }

  const verifyResponse = await verifyOTP(request, phone, otp, 'login');
  const verifyData = await verifyResponse.json();

  if (!verifyResponse.ok()) {
    throw new Error(`OTP verification failed: ${JSON.stringify(verifyData)}`);
  }

  return verifyData.access_token || verifyData.access;
}

export async function createDriverProfile(request: APIRequestContext, token: string, profileData: any) {
  // Driver profile creation is in accounts app at /api/v1/auth/driver/register/
  const response = await request.post(`${API_AUTH}/driver/register/`, {
    headers: { Authorization: `Bearer ${token}` },
    data: profileData,
  });
  return response;
}

export async function submitAccreditationApplication(request: APIRequestContext, token: string, appData: any) {
  // Accreditation apply is at /api/v1/driver/accreditation/apply/
  const response = await request.post(`${API_DRIVER}/accreditation/apply/`, {
    headers: { Authorization: `Bearer ${token}` },
    data: appData,
  });
  return response;
}

export async function uploadDocument(request: APIRequestContext, token: string, documentData: FormData) {
  const response = await request.post(`${API_DRIVER}/documents/`, {
    headers: { Authorization: `Bearer ${token}` },
    multipart: documentData,
  });
  return response;
}

export async function resubmitDocument(request: APIRequestContext, token: string, documentId: string, fileData: FormData) {
  const response = await request.post(`${API_DRIVER}/documents/${documentId}/resubmit/`, {
    headers: { Authorization: `Bearer ${token}` },
    multipart: fileData,
  });
  return response;
}

export async function getAccreditationStatus(request: APIRequestContext, token: string) {
  // Correct endpoint is /api/v1/driver/accreditation/me/
  const response = await request.get(`${API_DRIVER}/accreditation/me/`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response;
}

export async function lguLogin(request: APIRequestContext, phone: string, password: string) {
  // LGU officers use the same auth endpoint with two-step verification
  return getAuthToken(request, phone, password);
}

export async function getPendingAccreditations(request: APIRequestContext, token: string) {
  // Use the pending action endpoint which filters for both 'pending' and 'document_review' statuses
  const response = await request.get(`${API_LGU}/accreditations/pending/`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response;
}

export async function reviewAccreditation(request: APIRequestContext, token: string, accreditationId: string, action: 'approve' | 'reject' | 'request_docs', notes?: string) {
  const endpoint = action === 'approve' ? 'approve' : action === 'reject' ? 'reject' : 'request-more-docs';
  const response = await request.post(`${API_LGU}/accreditations/${accreditationId}/${endpoint}/`, {
    headers: { Authorization: `Bearer ${token}` },
    data: { notes },
  });
  return response;
}

export async function downloadBadge(request: APIRequestContext, token: string) {
  // Badge endpoint is at /api/v1/driver/accreditation/badge/
  const response = await request.get(`${API_DRIVER}/accreditation/badge/`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response;
}

export async function verifyBadgePublic(request: APIRequestContext, badgeNumber: string, driverId?: string, lguCode?: string) {
  // Public badge verification is at /api/v1/driver/public/verify-badge/
  let url = `${API_DRIVER}/public/verify-badge/?badge_number=${badgeNumber}`;
  if (driverId) url += `&driver_id=${driverId}`;
  if (lguCode) url += `&lgu_code=${lguCode}`;
  const response = await request.get(url);
  return response;
}

export async function createLGUOfficerProfile(request: APIRequestContext, userId: string, lguUnitId: string) {
  // Test-only endpoint to create LGUOfficerProfile
  const response = await request.post(`${API_DRIVER}/test/create-lgu-officer-profile/`, {
    data: { user_id: userId, lgu_unit_id: lguUnitId },
  });
  return response;
}

export async function promoteToStaff(request: APIRequestContext, userId: string) {
  // Test-only endpoint to promote user to staff
  const response = await request.post(`${API_DRIVER}/test/promote-to-staff/`, {
    data: { user_id: userId },
  });
  return response;
}

export async function getLGUUnits(request: APIRequestContext) {
  const response = await request.get(`${API_LGU}/units/`);
  return response;
}

// UI Helper functions
export async function waitForToast(page: Page, message: string) {
  await page.waitForSelector(`text=${message}`, { timeout: 10000 });
}

export async function fillPhoneInput(page: Page, phone: string) {
  await page.fill('input[type="tel"], input[name="phone"]', phone);
}

export async function fillOTPInputs(page: Page, otp: string) {
  const inputs = page.locator('input[name^="otp"], input[data-testid^="otp"]');
  const count = await inputs.count();
  for (let i = 0; i < count && i < otp.length; i++) {
    await inputs.nth(i).fill(otp[i]);
  }
}

// Wait for navigation after action
export async function waitForNavigation(page: Page, urlPattern?: string | RegExp) {
  if (urlPattern) {
    await page.waitForURL(urlPattern);
  } else {
    await page.waitForLoadState('networkidle');
  }
}