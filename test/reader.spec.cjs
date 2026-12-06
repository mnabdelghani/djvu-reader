const { test, expect } = require('@playwright/test');
async function loaded(page) {
  await page.goto('/?file=spec.djvu');
  await expect(page.locator('#canvas')).toHaveAttribute('aria-label', /^Page 1 of/, { timeout: 30000 });
}
async function position(page) {
  return page.locator('#viewport').evaluate(view => {
    const box = view.getBoundingClientRect(), frame = document.querySelector('#paper').getBoundingClientRect();
    return { x: (box.left + view.clientWidth / 2 - frame.left) / frame.width, y: (box.top + Math.min(140, view.clientHeight / 3) - frame.top) / frame.height };
  });
}
test('ribbon groups, collapse, keyboard tabs, and reading mode keep reading controls accessible', async ({ page }) => {
  await loaded(page);
  await expect(page.locator('#highlightSelection')).toBeVisible();
  await expect(page.locator('#annotationTool')).toBeHidden();
  await expect(page.locator('#contrast')).toBeHidden();
  await page.locator('#homeTab').focus(); await page.keyboard.press('ArrowRight');
  await expect(page.locator('#commentTab')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#annotationTool')).toBeVisible();
  await page.locator('#ribbonToggle').click();
  await expect(page.locator('#ribbon')).toBeHidden();
  await expect(page.locator('#zoom')).toBeVisible();
  await page.reload(); await expect(page.locator('#ribbon')).toBeHidden();
  await page.locator('#viewTab').click(); await page.locator('#readMode').click();
  await expect(page.locator('header')).toBeHidden(); await expect(page.locator('#exitReadMode')).toBeVisible();
  await page.keyboard.press('Escape'); await expect(page.locator('header')).toBeVisible();
  await expect(page.locator('#contrast')).toBeVisible();
  await page.locator('#readMode').click(); await page.keyboard.press('Control+f');
  await expect(page.locator('header')).toBeVisible();
  await expect(page.locator('#query')).toBeVisible(); await expect(page.locator('#query')).toBeFocused();
});
test('lazy thumbnails show real pages, navigate, rotate, and coexist with bookmarks', async ({ page }) => {
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await loaded(page); await page.locator('#thumbnailsToggle').click();
  const first = page.locator('[data-thumbnail="1"] canvas');
  await expect.poll(() => first.evaluate(c => c.width)).toBeGreaterThan(0);
  expect(await first.evaluate(c => [...c.getContext('2d').getImageData(0, 0, c.width, c.height).data].some((v, i) => i % 4 === 0 && v < 90))).toBe(true);
  const thirty = page.locator('[data-thumbnail="30"]'); await thirty.scrollIntoViewIfNeeded();
  await expect.poll(() => thirty.locator('canvas').evaluate(c => c.width), { timeout: 30000 }).toBeGreaterThan(0);
  await thirty.click(); await expect(page.locator('#page')).toHaveValue('30');
  await expect(thirty).toHaveAttribute('aria-current', 'page');
  const before = await thirty.locator('canvas').evaluate(c => c.width / c.height);
  await page.locator('#rotate').click();
  await expect.poll(() => thirty.locator('canvas').evaluate(c => c.width / c.height)).toBeGreaterThan(before);
  await page.locator('#outlineToggle').click(); await expect(page.locator('#thumbnailsPanel')).toBeHidden();
  await expect(page.locator('#outlinePanel')).toBeVisible();
  expect(errors).toEqual([]);
});
test('zoom and panel changes preserve the point being read and reload restores scroll position', async ({ page }) => {
  await loaded(page); await page.locator('#fitWidth').click();
  await page.locator('#viewport').evaluate(view => { view.scrollTop = document.querySelector('#paper').offsetTop + 400; });
  const before = await position(page);
  await page.locator('#zoomIn').click();
  const after = await position(page); expect(after.y).toBeCloseTo(before.y, 2); expect(after.x).toBeCloseTo(before.x, 2);
  await page.locator('#notesToggle').click(); const panel = await position(page); expect(panel.y).toBeCloseTo(after.y, 2);
  await page.locator('#notesToggle').click();
  const restored = await position(page);
  await expect.poll(() => page.evaluate(() => JSON.parse(sessionStorage.getItem('state')).position.y)).toBeCloseTo(restored.y, 2);
  await page.reload(); await expect(page.locator('#canvas')).toHaveAttribute('aria-label', /^Page 1 of/);
  expect((await position(page)).y).toBeCloseTo(restored.y, 2);
});
test('hand dragging, temporary Space pan, and Ctrl wheel zoom do not create marks', async ({ page }) => {
  await loaded(page); await page.locator('#zoom').selectOption('2');
  await page.locator('#handTool').click();
  const view = await page.locator('#viewport').boundingBox();
  const start = { x: view.x + view.width / 2, y: view.y + view.height / 2 };
  const pan = async () => { await page.mouse.move(start.x, start.y); await page.mouse.down(); await page.mouse.move(start.x - 75, start.y - 100, { steps: 6 }); await page.mouse.up(); };
  const before = await page.locator('#viewport').evaluate(v => v.scrollTop); await pan();
  await expect.poll(() => page.locator('#viewport').evaluate(v => v.scrollTop)).toBeGreaterThan(before + 80);
  await expect(page.locator('.annotationMark')).toHaveCount(0);
  await page.locator('#selectTool').click(); await page.locator('#viewport').focus(); await page.keyboard.down('Space');
  await expect(page.locator('#viewport')).toHaveClass(/handMode/); await pan(); await page.keyboard.up('Space');
  await expect(page.locator('#viewport')).not.toHaveClass(/handMode/);
  const point = await page.locator('#paper').evaluate((frame, start) => { const r = frame.getBoundingClientRect(); return { x: (start.x - r.left) / r.width, y: (start.y - r.top) / r.height }; }, start);
  await page.mouse.move(start.x, start.y); await page.keyboard.down('Control'); await page.mouse.wheel(0, -80); await page.keyboard.up('Control');
  await expect(page.locator('#zoom')).not.toHaveValue('2');
  const after = await page.locator('#paper').evaluate((frame, start) => { const r = frame.getBoundingClientRect(); return { x: (start.x - r.left) / r.width, y: (start.y - r.top) / r.height }; }, start);
  expect(after.x).toBeCloseTo(point.x, 2); expect(after.y).toBeCloseTo(point.y, 2);
});
test('Page Down scrolls a viewport in continuous mode and changes pages in single-page mode', async ({ page }) => {
  await loaded(page); await page.locator('#zoom').selectOption('2'); await page.locator('#viewport').focus();
  const before = await page.locator('#viewport').evaluate(v => ({ top: v.scrollTop, height: v.clientHeight }));
  await page.keyboard.press('PageDown');
  const after = await page.locator('#viewport').evaluate(v => v.scrollTop);
  expect(after - before.top).toBeCloseTo(before.height * .9, 0);
  await page.locator('#viewMode').selectOption('single'); await page.locator('#viewport').focus();
  await page.keyboard.press('PageDown'); await expect(page.locator('#page')).toHaveValue('2');
});
test('narrow panels stay closable, mutually exclusive, and inside the editor', async ({ page }) => {
  await page.setViewportSize({ width: 430, height: 650 }); await loaded(page);
  await page.locator('#thumbnailsToggle').click(); await expect(page.locator('#thumbnailsPanel')).toBeVisible();
  await page.getByRole('button', { name: 'Close page thumbnails', exact: true }).click();
  await page.locator('#notesToggle').click(); await page.locator('#textToggle').click();
  await expect(page.locator('#notesPanel')).toBeHidden(); await expect(page.locator('#textPanel')).toBeVisible();
  await page.getByRole('button', { name: 'Close text and search', exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.locator('#next')).toBeInViewport(); await expect(page.locator('#zoom')).toBeInViewport();
});
