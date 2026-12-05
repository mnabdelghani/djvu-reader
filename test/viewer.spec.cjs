const { test, expect } = require('@playwright/test');
async function loaded(page, file = 'spec.djvu') {
  await page.goto(`/?file=${file}`);
  await expect(page.locator('#status')).toContainText('Page 1 of', { timeout: 30000 });
  await expect(page.locator('#canvas')).toBeVisible();
}
test('renders real DjVu pixels under CSP without external requests', async ({ page }) => {
  const errors = [], external = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  page.on('request', req => { if (!req.url().startsWith('http://127.0.0.1:3177') && !req.url().startsWith('blob:')) external.push(req.url()); });
  await loaded(page);
  const pixels = await page.locator('#canvas').evaluate(c => {
    const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let dark = 0, light = 0;
    for (let i = 0; i < data.length; i += 4) { if (data[i] < 100) dark++; if (data[i] > 200) light++; }
    return { width: c.width, dark, light };
  });
  expect(pixels.width).toBeGreaterThan(100); expect(pixels.dark).toBeGreaterThan(100); expect(pixels.light).toBeGreaterThan(100);
  expect(errors).toEqual([]); expect(external).toEqual([]);
});
test('navigation, rotation, zoom, OCR search and state restoration', async ({ page }) => {
  await loaded(page);
  await expect(page.locator('#prev')).toBeDisabled();
  await page.locator('#next').click();
  await expect(page.locator('#status')).toContainText('Page 2 of');
  await page.locator('#page').fill('4'); await page.locator('#page').press('Enter');
  await expect(page.locator('#status')).toContainText('Page 4 of');
  await page.locator('#zoom').selectOption('width'); await page.locator('#rotate').click();
  await expect(page.locator('#canvas')).toHaveCSS('transform', 'matrix(0, 1, -1, 0, 0, 0)');
  await page.locator('#textToggle').click();
  await expect(page.locator('#pageText')).not.toBeEmpty();
  await page.locator('#query').fill('DjVu'); await page.locator('#searchButton').click();
  await expect(page.locator('#results button').first()).toBeVisible({ timeout: 30000 });
  await expect(page.locator('#searchStatus')).toContainText('matching pages', { timeout: 30000 });
  await page.reload();
  await expect(page.locator('#status')).toContainText('Page 4 of');
  await expect(page.locator('#zoom')).toHaveValue('width');
  await expect(page.locator('#textPanel')).toBeVisible();
  await expect(page.locator('#canvas')).toHaveCSS('transform', 'matrix(0, 1, -1, 0, 0, 0)');
  await page.locator('#viewport').focus(); await page.keyboard.press('Home');
  await expect(page.locator('#status')).toContainText('Page 1 of');
});
test('rapid navigation and reload do not show stale pages', async ({ page }) => {
  await loaded(page);
  await page.locator('#viewport').focus();
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');
  await expect(page.locator('#status')).toContainText('Page 4 of');
  await page.locator('#reload').click(); await page.locator('#reload').click();
  await expect(page.locator('#status')).toContainText('Page 4 of');
  await expect(page.locator('#canvas')).toHaveAttribute('aria-label', /^Page 4 of/);
});
test('single-page JB2 documents and narrow viewports', async ({ page }) => {
  await page.setViewportSize({ width: 430, height: 650 });
  await loaded(page, 'single.djvu');
  await expect(page.locator('#next')).toBeDisabled();
  await expect(page.locator('#prev')).toBeDisabled();
  await page.locator('#textToggle').click();
  await expect(page.locator('#pageText')).toContainText('No OCR text');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
for (const [file, message] of [['invalid.djvu', 'not a valid DjVu'], ['truncated.djvu', 'Cannot display'], ['indirect.djvu', 'Multi-file'], ['missing.djvu', 'Could not read']]) {
  test(`handles ${file}`, async ({ page }) => {
    await page.goto(`/?file=${file}`);
    await expect(page.locator('#welcome')).toContainText(message, { timeout: 30000 });
    await expect(page.locator('#next')).toBeDisabled();
  });
}
test('enforces file size limit', async ({ page }) => {
  await page.goto('/?limit=100');
  await expect(page.locator('#welcome')).toContainText('size limit');
});
test('bookmarks are plain text and navigate inside the document', async ({ page }) => {
  await loaded(page, 'bookmarks.djvu');
  await page.locator('#outlineToggle').click();
  await expect(page.locator('#outline button').first()).toBeVisible();
  const enabled = page.locator('#outline button:enabled');
  expect(await enabled.count()).toBeGreaterThan(0);
  await enabled.last().click();
  await expect(page.locator('#status')).toContainText('Page ');
});
