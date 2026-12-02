console.log('Starting debug test...');
const { chromium } = require('playwright');
console.log('Playwright loaded');

(async () => {
  console.log('Launching browser...');
  const browser = await chromium.launch({ headless: true });
  console.log('Browser launched');
  const page = await browser.newPage();
  console.log('Page created');

  page.on('response', async response => {
    const url = response.url();
    const method = response.request().method();
    const status = response.status();
    if (url.includes('/api/') && (method === 'POST' || method === 'GET')) {
      const body = await response.json().catch(() => null);
      if (body) {
        console.log(`RESPONSE: ${method} ${url} - ${status}`);
        console.log('  Body:', JSON.stringify(body).slice(0, 500));
      }
    }
  });

  console.log('Going to login page...');
  await page.goto('http://localhost:5173/login');
  console.log('Page loaded');
  await page.waitForSelector('h3:has-text("Welcome to Sakay.ph")', { timeout: 15000 });
  console.log('Login form found');
  await page.fill('input[placeholder*="09XX"]', '09181234567');
  console.log('Phone filled');
  await page.click('button[type="submit"]:has-text("Send OTP")');
  console.log('Send OTP clicked');
  await page.waitForSelector('text=Verification Code', { timeout: 30000 });
  console.log('OTP step shown');
  await page.fill('input[placeholder="••••••"]', '123456');
  console.log('OTP filled');
  await page.click('button[type="submit"]:has-text("Verify & Login")');
  console.log('Verify clicked');
  await page.waitForTimeout(8000);
  console.log('Test complete');
  await browser.close();
})();