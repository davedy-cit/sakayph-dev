import { test, expect } from '@playwright/test';

function generateTestLguOfficer() {
  const suffix = Date.now().toString().slice(-7);
  return {
    phone: `0917${suffix}`,
    fullName: `LGU Test Officer ${suffix}`,
    password: 'TestPass123!',
    email: `lgu${suffix}@quezoncity.gov.ph`,
  };
}

test.describe('LGU Officer Registration Workflow', () => {
  test.setTimeout(180000);

  test('should register an LGU officer, activate account, and login redirects to dashboard', async ({ page }) => {
    const officer = generateTestLguOfficer();
    let registrationOtp: string | null = null;
    let loginOtp: string | null = null;

    // Capture OTPs from API responses
    page.on('response', async (response) => {
      const url = response.url();
      if (!url.includes('/api/')) return;
      try {
        const body = await response.json().catch(() => null);
        if (!body) return;
        // OTP is returned in registration response (/auth/register/)
        // and login response (/auth/login/) when DEBUG=True
        if (body.otp && (url.includes('/auth/register/') || url.includes('/auth/login/') || url.includes('/auth/otp/request/'))) {
          console.log(`OTP captured from ${url}: ${body.otp}`);
          if (!registrationOtp) registrationOtp = body.otp;
          else if (!loginOtp) loginOtp = body.otp;
        }
      } catch {}
    });

    console.log(`\n=== LGU Officer Registration Test ===\nPhone: ${officer.phone}\n`);

    // ============ Step 1: Register ============
    console.log('Step 1: Go to registration page');
    await page.goto('/register');
    await page.waitForSelector('h1:has-text("Create Account")', { timeout: 15000 });

    console.log('Step 2: Select LGU Officer account type');
    await page.locator('button:has-text("LGU Officer")').first().click();
    await page.waitForTimeout(1000);

    // Verify LGU unit dropdown is visible
    await expect(page.locator('label:has-text("LGU Unit")')).toBeVisible({ timeout: 10000 });
    console.log('LGU Unit dropdown visible');

    // Wait for LGU units to load and select one
    await page.waitForTimeout(2000);
    const unitOptions = page.locator('select option').locator('text=/MM-/');
    const optionCount = await unitOptions.count();
    console.log(`LGU unit options found: ${optionCount}`);
    expect(optionCount).toBeGreaterThan(0);

    // Select the first LGU unit (skip placeholder at index 0)
    await page.selectOption('select', { index: 1 });
    const selectedValue = await page.locator('select').inputValue();
    console.log(`Selected LGU unit: ${selectedValue}`);
    expect(selectedValue).not.toBe('');

    console.log('Step 3: Fill registration form');
    // Use placeholder-based selectors since Input component doesn't set name attribute
    await page.fill('input[placeholder="Juan Dela Cruz"]', officer.fullName);
    await page.fill('input[type="email"]', officer.email);
    await page.fill('input[type="tel"]', officer.phone);
    // Password inputs: first is password, second is confirm_password
    await page.locator('input[type="password"]').nth(0).fill(officer.password);
    await page.locator('input[type="password"]').nth(1).fill(officer.password);
    console.log('Form filled');

    console.log('Step 4: Send OTP');
    await page.click('button[type="submit"]:has-text("Create Account")');
    await page.waitForSelector('text=Verification Code', { timeout: 30000 });
    console.log('OTP step shown');

    // Wait for OTP to be captured
    let attempts = 0;
    while (!registrationOtp && attempts < 30) {
      await page.waitForTimeout(1000);
      attempts++;
    }
    expect(registrationOtp).not.toBeNull();
    console.log(`Registration OTP: ${registrationOtp}`);

    console.log('Step 5: Verify OTP');
    const otpInput = page.locator('input[placeholder="••••••"]');
    await otpInput.fill(registrationOtp!);
    await page.waitForTimeout(500); // Let React re-render after fill
    // Click any button containing "Verify" text (matches "Verify & Register" or "Verifying...")
    await page.click('button:has-text("Verify")');

    // Wait for redirect after registration
    await page.waitForTimeout(3000);
    const regUrl = page.url();
    console.log(`URL after registration: ${regUrl}`);

    // ============ Step 2: Login ============
    console.log('\nStep 6: Go to login page');
    await page.goto('/login');
    await page.waitForSelector('h3:has-text("Welcome to Sakay.ph")', { timeout: 15000 });

    console.log('Step 7: Send OTP for login');
    await page.fill('input[type="tel"]', officer.phone);
    await page.getByRole('button', { name: 'Send OTP' }).click();
    await page.waitForSelector('text=Verification Code', { timeout: 30000 });

    // Wait for login OTP
    attempts = 0;
    while (!loginOtp && attempts < 30) {
      await page.waitForTimeout(1000);
      attempts++;
    }
    expect(loginOtp).not.toBeNull();
    console.log(`Login OTP: ${loginOtp}`);

    console.log('Step 8: Verify OTP and login');
    await page.locator('input[placeholder="••••••"]').fill(loginOtp!);
    await page.waitForTimeout(500);
    await page.click('button:has-text("Verify")');

    // Wait for redirect to LGU dashboard
    try {
      await page.waitForURL(/.*\/lgu\/dashboard/, { timeout: 30000 });
      console.log('✅ Successfully redirected to LGU Officer Dashboard');
    } catch (e) {
      const currentUrl = page.url();
      console.log(`❌ NOT redirected to /lgu/dashboard. Current URL: ${currentUrl}`);
      // Check if we're stuck on login (redirect loop)
      if (currentUrl.includes('/login')) {
        throw new Error('BUG: LGU officer login redirects back to /login (redirect loop) - no LGUOfficerProfile linked');
      }
      throw e;
    }

    // Wait for dashboard loading to complete, then verify the dashboard heading
    await expect(page.locator('text=Loading dashboard...')).toBeHidden({ timeout: 30000 });
    const finalUrl = page.url();
    const bodyText = await page.locator('body').textContent();
    console.log(`Final URL: ${finalUrl}`);
    console.log(`Body text snippet: ${(bodyText || '').slice(0, 300)}`);
    await expect(page.locator('h1:has-text("LGU Officer Dashboard")')).toBeVisible({ timeout: 15000 });
    console.log('✅ LGU Officer Dashboard loaded successfully');
  });
});
