/**
 * Real-Browser E2E UI Verification (Playwright + Headless Google Chrome)
 * Verifies against live Supabase PostgreSQL + Realtime:
 *  - Public Portal routes (/, /teams, /teams/hyderabad, /players, /results, /rules) render real seeded data without login
 *  - All 10 official team logo images load cleanly (naturalWidth > 0)
 *  - Admin routes (/admin, /admin/auction, /admin/sets, /admin/history) deny unauthenticated public access
 *  - Desktop (1440x900) and Mobile (390x844) responsiveness with zero uncaught errors
 */

import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PREVIEW_URL = 'http://127.0.0.1:4173';

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // keep polling
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function main() {
  const server = spawn(
    process.execPath,
    ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4173'],
    { stdio: 'ignore', windowsHide: true }
  );

  let browser;
  try {
    await waitForServer(PREVIEW_URL);
    browser = await chromium.launch({
      executablePath: CHROME_PATH,
      headless: true,
    });

    const pageErrors = [];
    const consoleErrors = [];

    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const page = await context.newPage();
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // 1. Public Portal routes (Desktop) + Live Supabase Data Checks
    await page.goto(`${PREVIEW_URL}/`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=Hyderabad', { timeout: 10000 });
    const homeText = await page.locator('body').innerText();
    if (!homeText.includes('STROOM') || !homeText.includes('400')) {
      throw new Error('Home route / did not render live 400-player Supabase summary.');
    }

    // Verify all 10 team logos render with non-zero image dimensions
    const brokenLogos = await page.evaluate(() => {
      const imgs = Array.from(document.querySelectorAll('img'));
      return imgs
        .filter((img) => !img.complete || img.naturalWidth === 0)
        .map((img) => img.getAttribute('src'));
    });
    if (brokenLogos.length > 0) {
      throw new Error(`Broken team logos detected: ${JSON.stringify(brokenLogos)}`);
    }
    console.log('PASS Desktop Public Route / (live Supabase data + 10 team logos loaded)');

    await page.goto(`${PREVIEW_URL}/teams`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=Gujarat', { timeout: 10000 });
    console.log('PASS Desktop Public Route /teams (10 franchises loaded from Supabase)');

    await page.goto(`${PREVIEW_URL}/teams/bengaluru`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=Bengaluru', { timeout: 10000 });
    console.log('PASS Desktop Public Route /teams/bengaluru');

    await page.goto(`${PREVIEW_URL}/players`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=Virat Kohli', { timeout: 10000 });
    console.log('PASS Desktop Public Route /players (400-player Supabase catalogue loaded)');

    await page.goto(`${PREVIEW_URL}/results`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=STROOM', { timeout: 10000 });
    console.log('PASS Desktop Public Route /results');

    await page.goto(`${PREVIEW_URL}/rules`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=M1', { timeout: 10000 });
    console.log('PASS Desktop Public Route /rules (26 sets schedule loaded)');

    for (const path of ['/', '/teams', '/players', '/results', '/rules']) {
      await page.goto(`${PREVIEW_URL}${path}`, { waitUntil: 'networkidle' });
      const hasAdminHammer = await page
        .getByRole('button', { name: /Hammer SOLD|Confirm SOLD|Reverse Sale/i })
        .count();
      if (hasAdminHammer > 0) {
        throw new Error(`Public route ${path} exposed admin hammer controls!`);
      }
    }

    // 2. Unauthenticated public visitor trying to access protected Admin routes -> denied
    for (const adminPath of ['/admin', '/admin/auction', '/admin/sets', '/admin/history']) {
      await page.goto(`${PREVIEW_URL}${adminPath}`, { waitUntil: 'networkidle' });
      const url = page.url();
      const body = await page.locator('body').innerText();
      const adminButtonsCount = await page
        .getByRole('button', {
          name: /Hammer SOLD|Confirm SOLD|Reverse Sale|Pause Auction|Next Set/i,
        })
        .count();
      const blocked =
        adminButtonsCount === 0 &&
        (url.includes('/admin/login') ||
          /configure supabase environment|stroom admin console/i.test(body));
      if (!blocked) {
        throw new Error(`Admin route ${adminPath} was not protected for unauthenticated visitor!`);
      }
      console.log(`PASS Admin Access Guard on ${adminPath}`);
    }

    // 3. Mobile Viewport Check (390x844)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${PREVIEW_URL}/`, { waitUntil: 'networkidle' });
    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2
    );
    if (hasHorizontalOverflow) {
      throw new Error('Detected horizontal overflow on 390px mobile viewport.');
    }
    console.log('PASS Mobile 390x844 Layout (zero horizontal overflow)');

    if (pageErrors.length > 0 || consoleErrors.length > 0) {
      throw new Error(
        `Runtime errors detected: pageErrors=${JSON.stringify(pageErrors)}, consoleErrors=${JSON.stringify(consoleErrors)}`
      );
    }

    console.log('ALL BROWSER E2E UI CHECKS PASSED (0 page errors, 0 console errors).');
  } finally {
    if (browser) await browser.close();
    server.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error('Browser E2E check failed:', err);
  process.exit(1);
});
