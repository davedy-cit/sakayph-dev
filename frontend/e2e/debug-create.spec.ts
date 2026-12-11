import { test, expect } from '@playwright/test';

const API_BASE = 'http://localhost:8000/api/v1';
const AUTH_LOGIN = `${API_BASE}/auth/token/`;
const ADMIN = { phone: '+639000000000', password: 'AdminPass123!' };

async function authenticateViaAPI(page: any, phone: string, password: string) {
  const resp = await page.request.post(AUTH_LOGIN, {
    headers: { 'Content-Type': 'application/json' },
    data: { phone, password },
  });
  expect(resp.ok()).toBeTruthy();
  const data = await resp.json();
  const { access, refresh } = data;
  await page.addInitScript(
    ({ accessToken, refreshToken }) => {
      localStorage.setItem('access_token', accessToken);
      localStorage.setItem('refresh_token', refreshToken);
    },
    { accessToken: access, refreshToken: refresh }
  );
}

test('debug step 6 fixed: click create with form scope', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`CONSOLE ERROR: ${msg.text()}`);
  });
  page.on('pageerror', (err) => errors.push(`PAGE ERROR: ${err.message}`));

  await authenticateViaAPI(page, ADMIN.phone, ADMIN.password);
  await page.goto('/admin/surge-management', { waitUntil: 'domcontentloaded' });
  await page.waitForURL('**/admin/surge-management', { timeout: 15000 });
  await page.waitForTimeout(3000);
  await page.click('button:has-text("Create Surge Period")', { force: true });
  await page.waitForSelector('input[placeholder*="Typhoon Carina"]', { state: 'visible', timeout: 10000 });
  await page.fill('input[placeholder*="Typhoon Carina"]', 'Test E2E Surge');
  await page.fill('input[type="number"]', '1.8');
  await page.locator('select').first().selectOption('weather');
  const now = new Date();
  const startStr = new Date(now.getTime() + 3600000).toISOString().slice(0, 16);
  const endStr = new Date(now.getTime() + 7200000).toISOString().slice(0, 16);
  const datetimeInputs = page.locator('input[type="datetime-local"]');
  await datetimeInputs.nth(0).fill(startStr);
  await datetimeInputs.nth(1).fill(endStr);
  // Click Create button scoped to form
  await page.locator('form').locator('button:has-text("Create")', { hasNotText: 'Surge Period' }).first().click();
  await page.waitForTimeout(3000);
  expect(errors).toEqual([]);
});
