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

  const driver = generateTestDriver();
  console.log('Test driver:', driver);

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
  await page.fill('input[placeholder="09XX XXX XXXX"]', driver.phone);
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

  // Verify we're on OTP step
  const otpVisible = await page.locator('text=Verification Code').isVisible();
  console.log('OTP visible:', otpVisible);

  console.log('Test passed!');
  await browser.close();
}

runTest().catch(err => {
  console.error('Test failed:', err);
  process.exit(1);
});