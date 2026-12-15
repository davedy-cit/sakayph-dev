// LGU Officer View Docs - Vehicles & Franchises Verification
// Tests that the LGU officer can see driver vehicles and franchises in the View Docs modal
//
// Account: +639210000008 (Maria Santos Cruz, LGU Officer, Quezon City Government)

import { test, expect } from '@playwright/test';
import { API_BASE, API_AUTH, testOTP, loginUser, verifyOTP } from './fixtures';

test.describe('LGU Officer View Docs - Vehicles & Franchises', () => {
  test('should show driver vehicles and franchises in View Docs modal', async ({ page, request }) => {
    const phone = '+639210000008';
    const password = 'TestPass123!';

    // Step 1: Login via API to get tokens
    console.log('Step 1: Logging in as LGU officer via API');
    const loginResponse = await loginUser(request, phone, password);
    expect(loginResponse.ok()).toBeTruthy();
    const loginData = await loginResponse.json();
    const otp = loginData.otp || testOTP;

    const verifyResponse = await verifyOTP(request, phone, otp, 'login');
    expect(verifyResponse.ok()).toBeTruthy();
    const verifyData = await verifyResponse.json();
    const accessToken = verifyData.access_token || verifyData.access;
    const refreshToken = verifyData.refresh_token || verifyData.refresh;
    expect(accessToken).toBeDefined();
    expect(refreshToken).toBeDefined();

    // Step 2: Navigate to login page, inject tokens, and reload so AuthContext picks up the token
    // Note: initTokens() in api.ts requires BOTH access_token and refresh_token in localStorage
    console.log('Step 2: Injecting tokens and reloading');
    await page.goto('/login');
    await page.evaluate((tokens: { access: string; refresh: string }) => {
      localStorage.setItem('access_token', tokens.access);
      localStorage.setItem('refresh_token', tokens.refresh);
    }, { access: accessToken, refresh: refreshToken });
    await page.reload({ waitUntil: 'networkidle' });

    // Step 3: Navigate to LGU dashboard
    console.log('Step 3: Navigating to LGU Officer Dashboard');
    await page.goto('/lgu/dashboard');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(3000);

    // Debug: check what page we're on
    const currentUrl = page.url();
    console.log(`Current URL after navigation: ${currentUrl}`);

    const pageText = await page.locator('body').innerText();
    console.log(`Page text (first 500 chars): ${pageText.substring(0, 500)}`);

    await expect(page.locator('text=Loading dashboard...')).toBeHidden({ timeout: 30000 });
    await page.waitForSelector('h1:has-text("LGU Officer Dashboard")', { timeout: 15000 });

    // Step 4: Find a driver application with vehicles and franchises
    // Carlos Mendiola has vehicle ALK-39487(etrike) and franchise FR-2026-000487(active)
    console.log('Step 4: Finding driver application with vehicles and franchises');
    const appRow = page.locator('div[class*="card-hover"]').filter({ hasText: 'Carlos Mendiola' });
    await expect(appRow).toBeVisible({ timeout: 15000 });

    // Step 5: Click View Docs
    console.log('Step 5: Clicking View Docs');
    await appRow.locator('button:has-text("View Docs")').click();

    // Step 6: Wait for review modal
    console.log('Step 6: Waiting for review modal');
    await page.waitForSelector('text=Application Details', { timeout: 10000 });

    // Step 7: Verify driver info (scope to dialog since card behind modal also has the name)
    console.log('Step 7: Verifying driver info');
    await expect(page.locator('[role="dialog"]').locator('text=Carlos Mendiola')).toBeVisible();

    // Step 8: Verify documents section
    console.log('Step 8: Verifying documents section');
    await expect(page.locator('text=Submitted Documents')).toBeVisible();

    // Step 9: Verify vehicles section (NEW)
    console.log('Step 9: Verifying vehicles section');
    await expect(page.locator('text=Registered Vehicles')).toBeVisible();
    await expect(page.locator('text=ALK-39487').first()).toBeVisible();
    await expect(page.locator('text=E-Trike').first()).toBeVisible();

    // Step 10: Verify franchises section (NEW)
    console.log('Step 10: Verifying franchises section');
    await expect(page.locator('text=Registered Franchise(s)')).toBeVisible();
    await expect(page.locator('text=FR-2026-000487')).toBeVisible();

    console.log('\n  ✅ LGU Officer can see vehicles and franchises in View Docs modal\n');
  });
});
