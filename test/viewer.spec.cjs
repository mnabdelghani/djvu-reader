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
  await expect(page.locator('#paper .pageSurface')).toHaveAttribute('style', /rotate\(90deg\)/);
  await page.locator('#textToggle').click();
  await expect(page.locator('#pageText')).not.toBeEmpty();
  await page.locator('#query').fill('DjVu'); await page.locator('#searchButton').click();
  await expect(page.locator('#results button').first()).toBeVisible({ timeout: 30000 });
  await expect(page.locator('#searchStatus')).toContainText('matching pages', { timeout: 30000 });
  await page.reload();
  await expect(page.locator('#status')).toContainText('Page 4 of');
  await expect(page.locator('#zoom')).toHaveValue('width');
  await expect(page.locator('#textPanel')).toBeVisible();
  await expect(page.locator('#paper .pageSurface')).toHaveAttribute('style', /rotate\(90deg\)/);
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

test('continuous scrolling follows the page and keeps only nearby canvases', async ({ page }) => {
  await loaded(page);
  await expect(page.locator('#viewMode')).toHaveValue('continuous');
  await page.locator('#viewport').evaluate(view => { view.scrollTop = document.querySelector('[data-page="8"]').offsetTop; });
  await expect(page.locator('#status')).toContainText('Page 8 of');
  await expect(page.locator('#page')).toHaveValue('8');
  await expect.poll(() => page.locator('.pageCanvas').evaluateAll(canvases => canvases.filter(c => c.width > 0).length)).toBeLessThanOrEqual(3);
  await page.locator('#viewMode').selectOption('single');
  await expect(page.locator('.pageFrame:visible')).toHaveCount(1);
});
async function draw(page, tool, start = [.15, .25], end = [.5, .3]) {
  await page.locator('#commentTab').click();
  await page.locator('#annotationTool').selectOption(tool);
  const box = await page.locator('#paper .pageSurface').boundingBox();
  await page.mouse.move(box.x + box.width * start[0], box.y + box.height * start[1]);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * end[0], box.y + box.height * end[1], { steps: 5 });
  await page.mouse.up();
}
test('area highlights, underlines, and multilingual comments survive reload and rotation', async ({ page }) => {
  await loaded(page, 'single.djvu');
  await draw(page, 'highlight'); await expect(page.locator('#saveStatus')).toContainText('Saved to');
  await draw(page, 'underline', [.2, .5], [.7, .55]); await expect(page.locator('.annotationMark.underline')).toHaveCount(1);
  await draw(page, 'comment', [.65, .2], [.65, .2]);
  await expect(page.locator('#commentDialog')).toBeVisible();
  const comment = 'English français العربية русский Deutsch <script>plain text</script>';
  await page.locator('#commentInput').fill(comment); await page.locator('#commentSave').click();
  await expect(page.locator('.annotationMark.comment')).toHaveCount(1);
  const position = await page.locator('.annotationMark.highlight').getAttribute('style');
  await page.locator('#rotate').click(); await page.locator('#zoom').selectOption('width');
  await expect(page.locator('.annotationMark.highlight')).toHaveAttribute('style', position);
  await page.reload(); await expect(page.locator('.annotationMark.highlight')).toHaveCount(1);
  await expect(page.locator('.annotationMark.highlight')).toHaveAttribute('style', position);
  await page.locator('#notesToggle').click(); await expect(page.locator('#notesList')).toContainText(comment);
  await page.locator('#notesList button').filter({ hasText: 'Edit comment' }).last().click();
  await page.locator('#commentInput').fill('Updated comment'); await page.locator('#commentSave').click();
  await expect(page.locator('#notesList')).toContainText('Updated comment');
  await page.locator('#notesList button').filter({ hasText: 'Delete' }).first().click();
  await expect(page.locator('.annotationMark.highlight')).toHaveCount(0);
});
test('selecting embedded words creates aligned highlights and preserves failed comments', async ({ page }) => {
  await loaded(page);
  await expect(page.locator('#paper .textZone').first()).toBeAttached();
  await page.locator('#paper .textZone').first().evaluate(span => { const range = document.createRange(); range.selectNodeContents(span); const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range); });
  await page.locator('#highlightSelection').click();
  await expect(page.locator('#paper .annotationMark.highlight')).toHaveCount(1);
  const data = await page.evaluate(() => JSON.parse(sessionStorage.getItem('annotations')).annotations[0]);
  expect(data.quote.length).toBeGreaterThan(0); expect(data.rects[0].y).toBeGreaterThan(0);
  await page.locator('#notesToggle').click(); await page.locator('#notesList button').filter({ hasText: 'Edit comment' }).click();
  await page.locator('#commentInput').fill('Keep this draft'); await page.evaluate(() => { window.rejectSave = true; });
  await page.locator('#commentSave').click();
  await expect(page.locator('#commentError')).toContainText('Permission denied');
  await expect(page.locator('#commentInput')).toHaveValue('Keep this draft');
  await expect(page.locator('#commentDialog')).toBeVisible();
});
test('OCR language controls, cache, automatic mode, and clean text reading view', async ({ page }) => {
  await loaded(page, 'single.djvu'); await page.locator('#textToggle').click(); await page.locator('#ocrOptions summary').click();
  for (const language of ['fra', 'ara', 'rus', 'deu']) await page.locator(`#languages input[value="${language}"]`).check();
  await page.locator('#autoOcr').check();
  await expect(page.locator('#ocrStatus')).toContainText('OCR complete');
  expect((await page.evaluate(() => window.lastOcrRequest.languages)).sort()).toEqual(['ara', 'deu', 'eng', 'fra', 'rus']);
  await expect(page.locator('#pageText')).toContainText('Recognized sample text');
  await page.locator('#openReader').click(); await expect(page.locator('#readerText')).toHaveText('Recognized sample text');
  await page.locator('#readerFont').selectOption('serif'); await page.locator('#readerSize').fill('28'); await page.locator('#readerSize').press('Tab');
  await expect(page.locator('#readerText')).toHaveCSS('font-size', '28px');
  await page.reload(); await expect(page.locator('#readerText')).toHaveText('Recognized sample text');
  expect(await page.evaluate(() => window.lastOcrRequest)).toBeUndefined();
  await expect(page.locator('#autoOcr')).toBeChecked();
});
test('drawing after rotation stores source coordinates and stays aligned on screen', async ({ page }) => {
  await loaded(page, 'single.djvu'); await page.locator('#rotate').click();
  await draw(page, 'highlight', [.2, .3], [.4, .35]); await expect(page.locator('.annotationMark.highlight')).toHaveCount(1);
  const rect = await page.evaluate(() => JSON.parse(sessionStorage.getItem('annotations')).annotations[0].rects[0]);
  expect(rect.x).toBeCloseTo(.3, 2); expect(rect.y).toBeCloseTo(.6, 2);
  expect(rect.width).toBeCloseTo(.05, 2); expect(rect.height).toBeCloseTo(.2, 2);
});
test('math symbols insert at the comment selection and persist as Unicode', async ({ page }) => {
  await loaded(page, 'single.djvu');
  await draw(page, 'comment', [.4, .4], [.4, .4]);
  await page.locator('#commentInput').fill('x ? y; \\frac{1}{3}');
  await page.locator('#commentInput').evaluate(input => input.setSelectionRange(2, 3));
  await page.locator('#mathSymbols summary').click();
  await page.getByRole('button', { name: 'Insert less than or equal', exact: true }).click();
  await expect(page.locator('#commentInput')).toHaveValue('x ≤ y; \\frac{1}{3}');
  await page.locator('#commentSave').click(); await expect(page.locator('#saveStatus')).toContainText('Saved to');
  await page.reload(); await expect(page.locator('.annotationMark.comment')).toHaveCount(1);
  await page.locator('#notesToggle').click(); await expect(page.locator('#notesList')).toContainText('x ≤ y; \\frac{1}{3}');
  await page.locator('#notesToggle').click(); await page.locator('#viewMode').selectOption('text');
  await expect(page.locator('#reader .mathNotice')).toContainText('Check formulas against the original page');
  await page.locator('#viewOriginal').click(); await expect(page.locator('#canvas')).toBeVisible();
  await expect(page.locator('#viewMode')).toHaveValue('continuous');
});
test('equation areas remain exact with word snapping disabled', async ({ page }) => {
  await loaded(page); await page.locator('#commentTab').click(); await page.locator('#snapToText').uncheck();
  await draw(page, 'highlight', [.15, .2], [.75, .45]);
  await expect(page.locator('#paper .annotationMark.highlight')).toHaveCount(1);
  const rect = await page.evaluate(() => JSON.parse(sessionStorage.getItem('annotations')).annotations[0].rects[0]);
  expect(rect.x).toBeCloseTo(.15, 2); expect(rect.y).toBeCloseTo(.2, 2);
  expect(rect.width).toBeCloseTo(.6, 2); expect(rect.height).toBeCloseTo(.25, 2);
  await page.reload(); await expect(page.locator('#paper .annotationMark.highlight')).toHaveCount(1);
  await expect(page.locator('#snapToText')).not.toBeChecked();
});
