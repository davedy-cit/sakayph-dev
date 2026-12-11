import { test, expect } from '@playwright/test';
import * as fs from 'fs';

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
    ({ accessToken, refreshToken }: { accessToken: string; refreshToken: string }) => {
      localStorage.setItem('access_token', accessToken);
      localStorage.setItem('refresh_token', refreshToken);
    },
    { accessToken: access, refreshToken: refresh }
  );
}

test('debug admin dashboard page', async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(`CONSOLE: ${msg.text()}`);
  });
  page.on('pageerror', (err) => consoleErrors.push(`PAGE ERROR: ${err.message}`));

  await authenticateViaAPI(page, ADMIN.phone, ADMIN.password);

  await page.goto('/admin/dashboard', { waitUntil: 'domcontentloaded' });
  await page.waitForURL('**/admin/dashboard', { timeout: 15000 });

  await page.waitForTimeout(5000);

  const url = page.url();
  const h1Count = await page.locator('h1').count();
  const h1Texts = await page.locator('h1').allTextContents();
  const title = await page.title();
  const bodyText = await page.locator('body').innerText();
  const totalUsersCount = await page.locator('text=Total Users').count();
  const totalUsersLocator = await page.locator('p:has-text("Total Users")').count();
  const spinnerCount = await page.locator('.animate-spin').count();
  const isLoading = await page.locator('text=Loading admin dashboard').count();
  const isLogin = url.includes('/login');

  const results = {
    url,
    title,
    h1Count,
    h1Texts,
    consoleErrors,
    bodyTextFirst1000: bodyText.substring(0, 1000),
    totalUsersCount,
    totalUsersLocator,
    spinnerCount,
    isLoading,
    isLogin,
  };

  fs.writeFileSync('/tmp/debug-admin-results.json', JSON.stringify(results, null, 2));
});
