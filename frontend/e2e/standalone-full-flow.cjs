const { chromium } = require('playwright');

function generateTestDriver() {
  const suffix = Date.now().toString().slice(-7);
  return {
    phone: `0917${suffix}`,
    fullName: `Test Driver ${suffix}`,
    password: 'TestPass123!',
    email: `driver${suffix}@test.com`,
  };
}

async function runTest() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  page.on('console', msg => console.log('CONSOLE:', msg.type(), msg.text()));
  page.on('pageerror', err => console.log('PAGE ERROR:', err.message));

  let registrationOtp = null;
  let loginOtp = null;

  // Intercept all responses for debugging
  page.on('response', async response => {
    const url = response.url();
    const method = response.request().method();
    const status = response.status();
    if (url.includes('/api/') && (method === 'POST' || method === 'GET')) {
      const body = await response.json().catch(() => null);
      if (body) {
        console.log(`RESPONSE: ${method} ${url} - ${status}`);
        console.log('  Body:', JSON.stringify(body).slice(0, 500));
        if (body.otp) {
          if (url.includes('/auth/register/')) {
            registrationOtp = body.otp;
            console.log('  *** Registration OTP captured:', registrationOtp);
          } else if (url.includes('/auth/login/')) {
            loginOtp = body.otp;
            console.log('  *** Login OTP captured:', loginOtp);
          } else if (url.includes('/auth/otp/request/')) {
            // Both registration and login OTP requests return OTP
            if (loginOtp === null) { // Only capture if we haven't got login OTP yet
              loginOtp = body.otp;
              console.log('  *** OTP request captured:', loginOtp);
            }
          }
        }
      }
    }
    // Log failed responses
    if (status >= 400 && url.includes('/api/')) {
      console.log(`FAILED RESPONSE: ${method} ${url} - ${status}`);
      const body = await response.json().catch(() => null);
      if (body) {
        console.log('  Body:', JSON.stringify(body).slice(0, 500));
      }
    }
  });

  const driver = generateTestDriver();
  console.log('Test driver:', driver);

  // ============ REGISTRATION ============
  // Step 1: Go to registration page
  console.log('Going to /register');
  await page.goto('http://localhost:5173/register');
  await page.waitForSelector('h1:has-text("Create Account")', { timeout: 15000 });
  console.log('On register page');

  // Step 2: Select Driver account type
  await page.locator('button:has-text("Driver")').first().click();
  await page.waitForTimeout(500);
  console.log('Selected Driver');

  // Step 3: Fill registration form - use placeholder-based selectors
  await page.fill('input[placeholder="Juan Dela Cruz"]', driver.fullName);
  await page.fill('input[placeholder*="09XX"]', driver.phone);
  await page.fill('input[placeholder="juan@example.com"]', driver.email);
  await page.fill('input[placeholder="••••••••"]', driver.password);
  // Find the second password input (confirm password)
  const passwordInputs = page.locator('input[placeholder="••••••••"]');
  await passwordInputs.nth(1).fill(driver.password);
  console.log('Filled form');

  // Step 4: Send OTP
  console.log('Clicking Send OTP');
  await page.click('button[type="submit"]:has-text("Send OTP & Continue")');
  console.log('Clicked Send OTP');

  // Wait for OTP step to show
  await page.waitForSelector('text=Verification Code', { timeout: 30000 });
  console.log('OTP step shown');

  // Step 5: Verify OTP - use testOTP
  await page.fill('input[placeholder="••••••"]', '123456');
  console.log('Filled OTP with testOTP');

  await page.click('button[type="submit"]:has-text("Verify & Register")');
  console.log('Clicked Verify & Register');

  // Wait for redirect to login
  await page.waitForURL(/.*login/, { timeout: 30000 });
  console.log('Redirected to login');
  await page.waitForSelector('h3:has-text("Welcome to Sakay.ph")', { timeout: 15000 });
  console.log('Login page loaded');

  // ============ LOGIN ============
  // Step 6: Login with phone
  console.log('Filling login phone');
  await page.fill('input[placeholder*="09XX"]', driver.phone);
  await page.click('button[type="submit"]:has-text("Send OTP")');
  console.log('Clicked Send OTP for login');

  // Wait for OTP step
  await page.waitForSelector('text=Verification Code', { timeout: 30000 });
  console.log('Login OTP step shown');

  // Wait for login OTP from API (returned in the OTP request response)
  let attempts = 0;
  while (!loginOtp && attempts < 30) {
    await page.waitForTimeout(1000);
    attempts++;
  }

  if (!loginOtp) {
    throw new Error('Failed to get login OTP from API');
  }

  console.log('Using login OTP:', loginOtp);

  // Fill login OTP - single input field with placeholder "••••••"
  await page.fill('input[placeholder="••••••"]', loginOtp.toString());
  console.log('Filled login OTP');

  await page.click('button[type="submit"]:has-text("Verify & Login")');
  console.log('Clicked Verify & Login');

  // Wait for redirect to driver dashboard OR registration page
  await page.waitForURL(/.*driver\/(dashboard|registration)/, { timeout: 30000 });
  // Wait a bit more for any additional redirects
  await page.waitForTimeout(2000);
  const currentUrl = page.url();
  console.log('Final URL:', currentUrl);

  // Check if loading state appears
  const loadingVisible = await page.locator('text=Loading dashboard...').isVisible().catch(() => false);
  console.log('Loading dashboard visible:', loadingVisible);

  // Check for error message
  const errorVisible = await page.locator('text=Please log in to access the dashboard').isVisible().catch(() => false);
  console.log('Error message visible:', errorVisible);

  // Check page content
  const bodyText = await page.locator('body').innerText().catch(() => '');
  console.log('Page body text (first 500 chars):', bodyText.slice(0, 500));

  // Check which page we're on
  if (currentUrl.includes('/driver/registration')) {
    // Verify registration page loaded
    try {
      await page.waitForSelector('text=Driver Registration', { timeout: 15000 });
      console.log('Driver registration page loaded');
    } catch (e) {
      try {
        await page.waitForSelector('h1:has-text("Driver Registration")', { timeout: 15000 });
        console.log('Driver registration page loaded (h1 found)');
      } catch (e2) {
        console.log('Could not find registration page elements');
        throw e2;
      }
    }
    console.log('=== FULL FLOW TEST PASSED (redirected to registration) ===');
  } else {
    // Verify dashboard loaded
    try {
      await page.waitForSelector('h1:has-text("Driver Dashboard")', { timeout: 30000 });
      console.log('Driver dashboard loaded (h1 found)');
    } catch (e) {
      // Try alternative selectors
      try {
        await page.waitForSelector('header:has-text("Driver Dashboard")', { timeout: 10000 });
        console.log('Driver dashboard loaded (header found)');
      } catch (e2) {
        try {
          await page.waitForSelector('text=Welcome back', { timeout: 10000 });
          console.log('Driver dashboard loaded (welcome text found)');
        } catch (e3) {
          console.log('Could not find dashboard elements');
          throw e3;
        }
      }
    }
    console.log('=== FULL FLOW TEST PASSED (dashboard loaded) ===');
  }
  await browser.close();
}

runTest().catch(err => {
  console.error('Test failed:', err);
  process.exit(1);
});