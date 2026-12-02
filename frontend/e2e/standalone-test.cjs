const { chromium } = require('playwright');
const { test, expect } = require('@playwright/test');

async function runTest() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  page.on('console', msg => console.log('CONSOLE:', msg.type(), msg.text()));
  page.on('pageerror', err => console.log('PAGE ERROR:', err.message));

  console.log('Going to login page...');
  await page.goto('http://localhost:5173/login');
  console.log('Page loaded, waiting for React to hydrate...');
  await page.waitForSelector('h3:has-text("Welcome to Sakay.ph")', { timeout: 15000 });
  const text = await page.locator('h3:has-text("Welcome to Sakay.ph")').textContent();
  console.log('Found:', text);

  // Test assertion
  if (text !== 'Welcome to Sakay.ph') {
    throw new Error('Text mismatch');
  }

  console.log('Test passed!');
  await browser.close();
}

runTest().catch(err => {
  console.error('Test failed:', err);
  process.exit(1);
});