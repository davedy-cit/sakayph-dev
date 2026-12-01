const { chromium } = require('playwright');

async function runLGUOfficerTest() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  page.on('console', msg => console.log('CONSOLE:', msg.type(), msg.text()));
  page.on('pageerror', err => console.log('PAGE ERROR:', err.message));

  let loginOtp = null;

  // Intercept responses for OTP capture
  page.on('response', async response => {
    const url = response.url();
    const method = response.request().method();
    const status = response.status();
    if (url.includes('/api/') && (method === 'POST' || method === 'GET')) {
      const body = await response.json().catch(() => null);
      if (body) {
        console.log(`RESPONSE: ${method} ${url} - ${status}`);
        if (body.otp && url.includes('/auth/otp/request/')) {
          loginOtp = body.otp;
          console.log('  *** LGU Officer Login OTP captured:', loginOtp);
        }
      }
    }
    if (status >= 400 && url.includes('/api/')) {
      console.log(`FAILED RESPONSE: ${method} ${url} - ${status}`);
      const body = await response.json().catch(() => null);
      if (body) {
        console.log('  Body:', JSON.stringify(body).slice(0, 500));
      }
    }
  });

  console.log('=== LGU OFFICER WORKFLOW TEST ===');

  // ============ LGU OFFICER LOGIN ============
  console.log('\n--- Step 1: LGU Officer Login ---');
  await page.goto('http://localhost:5173/login');
  await page.waitForSelector('h3:has-text("Welcome to Sakay.ph")', { timeout: 15000 });
  console.log('Login page loaded');

  // Fill phone
  await page.fill('input[placeholder*="09XX"]', '09181234567');
  console.log('Filled LGU Officer phone');

  // Send OTP
  await page.click('button[type="submit"]:has-text("Send OTP")');
  console.log('Clicked Send OTP');

  // Wait for OTP step
  await page.waitForSelector('text=Verification Code', { timeout: 30000 });
  console.log('OTP step shown');

  // Wait for OTP from API
  let attempts = 0;
  while (!loginOtp && attempts < 30) {
    await page.waitForTimeout(1000);
    attempts++;
  }

  if (!loginOtp) {
    throw new Error('Failed to get LGU officer login OTP from API');
  }

  console.log('Using LGU Officer login OTP:', loginOtp);

  // Fill OTP
  await page.fill('input[placeholder="••••••"]', loginOtp.toString());
  console.log('Filled LGU Officer login OTP');

  await page.click('button[type="submit"]:has-text("Verify & Login")');
  console.log('Clicked Verify & Login');

  // Wait for redirect to dashboard (LGU officers go to /lgu/dashboard)
  await page.waitForURL(/.*\/lgu\/dashboard/, { timeout: 30000 });
  await page.waitForTimeout(2000);

  const currentUrl = page.url();
  console.log('Final URL after login:', currentUrl);

  // ============ VERIFY LGU OFFICER DASHBOARD ============
  console.log('\n--- Step 2: Verify LGU Officer Dashboard ---');

  // Wait for dashboard to load
  try {
    await page.waitForSelector('h1:has-text("LGU Officer Dashboard")', { timeout: 15000 });
    console.log('✅ LGU Officer Dashboard header found');
  } catch (e) {
    // Try alternative
    const bodyText = await page.locator('body').innerText().catch(() => '');
    console.log('Page content (first 500):', bodyText.slice(0, 500));
    throw new Error('LGU Officer Dashboard not found');
  }

  // Check stats cards
  const statsCards = await page.locator('text=Total Applications, text=Pending Review, text=Approved, text=Rejected').count();
  console.log('Stats cards found:', statsCards);

  // Check filters
  const searchInput = await page.locator('input[placeholder*="Search"]').isVisible().catch(() => false);
  console.log('Search input visible:', searchInput);

  // Check applications table
  const applicationsTable = await page.locator('text=Accreditation Applications').isVisible().catch(() => false);
  console.log('Applications section visible:', applicationsTable);

  // ============ TEST FILTERS ============
  console.log('\n--- Step 3: Test Filters ---');

  // Test status filter
  const statusSelect = page.locator('select').filter({ hasText: 'All Statuses' }).first();
  if (await statusSelect.isVisible().catch(() => false)) {
    await statusSelect.selectOption('pending');
    console.log('Status filter: Selected Pending');
    await page.waitForTimeout(1000);

    await statusSelect.selectOption('');
    console.log('Status filter: Cleared');
  }

  // Test sort
  const sortSelect = page.locator('select').filter({ hasText: 'Newest First' }).first();
  if (await sortSelect.isVisible().catch(() => false)) {
    await sortSelect.selectOption('created_at');
    console.log('Sort: Oldest First');
    await page.waitForTimeout(1000);

    await sortSelect.selectOption('-created_at');
    console.log('Sort: Newest First');
  }

  // ============ TEST VIEW DOCUMENTS ============
  console.log('\n--- Step 4: Test View Documents ---');

  // Look for View Docs button
  const viewDocsBtn = page.locator('button:has-text("View Docs")').first();
  if (await viewDocsBtn.isVisible().catch(() => false)) {
    await viewDocsBtn.click();
    console.log('Clicked View Docs');

    // Wait for modal
    await page.waitForSelector('text=Application Details', { timeout: 10000 });
    console.log('Document review modal opened');

    // Check for documents list
    const docsList = await page.locator('text=Submitted Documents').isVisible().catch(() => false);
    console.log('Documents section visible:', docsList);

    // Close modal - use the close button (X icon) or press Escape
    await page.keyboard.press('Escape');
    // Wait for modal to close
    await page.waitForSelector('text=Application Details', { state: 'hidden', timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(500);
  } else {
    console.log('No applications to view (empty state)');
  }

  // ============ TEST APPROVE/REJECT ============
  console.log('\n--- Step 5: Test Approve/Reject Actions ---');

  // Check for approve button
  const approveBtn = page.locator('button:has-text("Approve")').first();
  if (await approveBtn.isVisible().catch(() => false)) {
    console.log('Approve button found');

    // Click approve
    await approveBtn.click();
    console.log('Clicked Approve');

    // Wait for modal
    await page.waitForSelector('text=Approve Application', { timeout: 10000 });
    console.log('Approve modal opened');

    // Add notes
    await page.fill('textarea[placeholder*="Optional"]', 'Approved via automated test');
    console.log('Added approval notes');

    // Submit approve - target the button within the approve modal (use force to bypass backdrop)
    await page.locator('text=Approve Application').locator('..').locator('button:has-text("Approve")').click({ force: true });
    console.log('Submitted approve');

    // Wait for toast/success
    await page.waitForTimeout(2000);
    console.log('Approve action completed');
  } else {
    console.log('No pending applications to approve');
  }

  // ============ TEST DRIVER VIEW SWITCH ============
  console.log('\n--- Step 6: Test Driver View Switch ---');

  const driverViewBtn = page.locator('button:has-text("Driver View")');
  if (await driverViewBtn.isVisible().catch(() => false)) {
    await driverViewBtn.click();
    console.log('Clicked Driver View');

    // Wait for navigation - LGU officer may not have driver access, so check for redirect
    try {
      await page.waitForURL(/.*driver\/dashboard/, { timeout: 5000 });
      console.log('Navigated to driver dashboard');

      // Check for driver dashboard elements
      const driverDashboard = await page.locator('h1:has-text("Driver Dashboard"), text=Welcome back').isVisible().catch(() => false);
      console.log('Driver dashboard visible:', driverDashboard);
    } catch (e) {
      // LGU officer without driver profile will be redirected away
      const currentUrl = page.url();
      console.log('Navigation result - current URL:', currentUrl);
      console.log('Note: LGU officer without driver profile cannot access driver dashboard');
    }
  }

  console.log('\n=== LGU OFFICER WORKFLOW TEST COMPLETED ===');
  await browser.close();
}

runLGUOfficerTest().catch(err => {
  console.error('Test failed:', err);
  process.exit(1);
});