import { isPublicHttps } from './checks.mjs';

// Opens a URL in a headless browser page and returns what a visitor sees.
// Runs with no secrets in the environment. Total time limit is 20 seconds.
export async function renderPage(browser, url) {
  const context = await browser.newContext({ acceptDownloads: false, viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  await page.route('**/*', (route) => {
    const target = route.request().url();
    if (/^(data|blob):/.test(target) || isPublicHttps(target)) return route.continue();
    return route.abort();
  });
  try {
    const resp = await page.goto(url, { waitUntil: 'load', timeout: 17000 });
    await page.waitForTimeout(3000);
    const text = (await page.innerText('body')).replace(/\s+/g, ' ').slice(0, 8000);
    const shot = await page.screenshot({ type: 'jpeg', quality: 60 });
    return {
      outcome: 'ok', status: resp ? resp.status() : 0, finalUrl: page.url(),
      title: await page.title(), text, screenshot: shot.toString('base64'),
    };
  } catch (e) {
    const outcome = /ERR_NAME_NOT_RESOLVED/.test(String(e.message)) ? 'dns' : 'error';
    return { outcome, status: 0, finalUrl: url, title: '', text: '', screenshot: '' };
  } finally {
    await context.close();
  }
}
