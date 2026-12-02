const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  page.on('response', async response => {
    const url = response.url();
    if (url.includes('/auth/profile/user/me/')) {
      const body = await response.json().catch(() => null);
      console.log('USER PROFILE RESPONSE:', JSON.stringify(body, null, 2));
    }
  });

  await page.goto('http://localhost:5173/login');
  await page.waitForSelector('h3:has-text("Welcome to Sakay.ph")', { timeout: 15000 });
  await page.fill('input[placeholder*="09XX"]', '09181234567');
  await page.click('button[type="submit"]:has-text("Send OTP")');
  await page.waitForSelector('text=Verification Code', { timeout: 30000 });
  await page.fill('input[placeholder="••••••"]', '123456');
  await page.click('button[type="submit"]:has-text("Verify & Login")');
  await page.waitForTimeout(5000);
  await browser.close();
})();