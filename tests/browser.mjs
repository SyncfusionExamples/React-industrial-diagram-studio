import { chromium } from 'playwright-core';
import { preview } from 'vite';
/** Serves ./dist and opens Chrome. Set CHROME to a browser path if Chrome is not installed in the default place. */
export async function start() {
  const server = await preview({ preview: { port: 4199 } });
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' });
  return { url: server.resolvedUrls.local[0], browser, stop: async () => { await browser.close(); await server.close(); } };
}
export async function open(browser, url, viewport = { width: 1440, height: 900 }) {
  const page = await browser.newPage({ viewport, acceptDownloads: true });
  const log = [];
  page.on('console', m => { if (['error', 'warning'].includes(m.type())) log.push(m.text()); });
  page.on('requestfailed', r => log.push(`request failed: ${r.url()}`));
  page.on('pageerror', e => log.push(String(e.stack)));
  await page.goto(url);
  await page.waitForFunction(() => window.studio, null, { timeout: 300000 });
  await page.waitForTimeout(400);
  // Dismiss the trial banner the way a user would; it overlaps the toolbar.
  const banner = page.locator('.sf-license-validation-banner');
  if (await banner.count()) { const b = await banner.boundingBox(); await page.mouse.click(b.x + b.width - 23, b.y + b.height / 2); await banner.waitFor({ state: 'detached', timeout: 3000 }); }
  return { page, log };
}
