const { _electron: electron } = require('playwright');
const { expect } = require('@playwright/test');
const { downloadAndUnzipVSCode } = require('@vscode/test-electron');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');

(async () => {
  const root = path.resolve(__dirname, '..');
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'djvu-ui-'));
  const books = await fs.mkdtemp(path.join(os.tmpdir(), 'djvu-books-'));
  const book = path.join(books, 'book.djvu');
  const originalBytes = await fs.readFile(path.join(root, 'test', 'fixtures', 'spec.djvu'));
  await fs.writeFile(book, originalBytes);
  await fs.mkdir(path.join(profile, 'User'));
  await fs.writeFile(path.join(profile, 'User', 'settings.json'), JSON.stringify({
    'workbench.startupEditor': 'none', 'chat.disableAIFeatures': true,
    'telemetry.telemetryLevel': 'off', 'workbench.enableExperiments': false,
    'security.workspace.trust.enabled': false,
  }));
  const env = { ...process.env, DJVU_UI_BOOK: book }; delete env.ELECTRON_RUN_AS_NODE;
  const app = await electron.launch({
    executablePath: await downloadAndUnzipVSCode(), env, timeout: 60000,
    args: ['--no-sandbox', '--disable-gpu', '--skip-welcome', '--skip-release-notes',
      '--disable-workspace-trust', '--user-data-dir=' + profile,
      '--extensions-dir=' + path.join(profile, 'extensions'), '--extensionDevelopmentPath=' + root, '--extensionTestsPath=' + path.join(root, 'test', 'ui-bootstrap.cjs')],
  });
  try {
    const window = await app.firstWindow();
    await window.locator('.monaco-workbench').waitFor({ timeout: 60000 });
    let frame;
    const deadline = Date.now() + 60000;
    while (Date.now() < deadline) {
      for (const candidate of window.frames()) {
        if (await candidate.locator('#status').count().catch(() => 0)) { frame = candidate; break; }
      }
      if (frame && /Page 1 of/.test(await frame.locator('#status').textContent())) break;
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    assert.ok(frame, 'VS Code opens the DjVu webview');
    assert.match(await frame.locator('#status').textContent(), /Page 1 of/, await frame.locator('#welcome').textContent());
    await frame.locator('#next').click();
    await frame.locator('#canvas[aria-label^="Page 2 of"]').waitFor({ timeout: 30000 });
    await frame.locator('#reload').click();
    await frame.locator('#canvas[aria-label^="Page 2 of"]').waitFor({ timeout: 30000 });
    // Exercise the actual webview-to-extension bridge and real filesystem, not a mock.
    await frame.locator('#paper .textZone').first().evaluate(span => {
      const range = document.createRange(); range.selectNodeContents(span); getSelection().removeAllRanges(); getSelection().addRange(range);
    });
    await frame.locator('#highlightSelection').click();
    await expect(frame.locator('#saveStatus')).toContainText('Saved to book.annotations.json');
    let sidecar = JSON.parse(await fs.readFile(path.join(books, 'book.annotations.json'), 'utf8'));
    assert.equal(sidecar.annotations.length, 1); assert.equal(sidecar.annotations[0].page, 2);
    await frame.locator('#notesToggle').click();
    await frame.locator('#notesList button').filter({ hasText: 'Edit comment' }).click();
    await frame.locator('#commentInput').fill('English français العربية русский Deutsch'); await frame.locator('#commentSave').click();
    await expect(frame.locator('#commentDialog')).not.toBeVisible();
    await frame.locator('#notesToggle').click(); await frame.locator('#textToggle').click();
    await frame.locator('#ocrOptions summary').click();
    await frame.locator('#ocrPage').click();
    await expect(frame.locator('#ocrStatus')).toContainText('OCR complete', { timeout: 180000 });
    sidecar = JSON.parse(await fs.readFile(path.join(books, 'book.annotations.json'), 'utf8'));
    assert.ok(sidecar.ocr[2].text.length > 100); assert.ok(sidecar.ocr[2].zones.length > 10);
    assert.equal(sidecar.annotations[0].comment, 'English français العربية русский Deutsch');
    assert.deepEqual(await fs.readFile(book), originalBytes, 'The DjVu document remains unchanged');
    await frame.locator('#reload').click();
    await expect(frame.locator('#paper .annotationMark.highlight')).toHaveCount(1);
    await expect(frame.locator('#pageText')).toHaveText(sidecar.ocr[2].text);
    // A changed external sidecar must not be silently replaced.
    await fs.writeFile(path.join(books, 'book.annotations.json'), 'external edit');
    await frame.locator('#notesToggle').click();
    await frame.locator('#notesList button').filter({ hasText: 'Edit comment' }).click();
    await frame.locator('#commentInput').fill('Unsaved draft'); await frame.locator('#commentSave').click();
    await expect(frame.locator('#commentError')).toContainText('changed outside');
    assert.equal(await fs.readFile(path.join(books, 'book.annotations.json'), 'utf8'), 'external edit');
    await frame.locator('#commentCancel').click();
    await fs.mkdir(path.join(root, 'artifacts'), { recursive: true });
    await window.screenshot({ path: path.join(root, 'artifacts', `vscode-${process.platform}.png`) });
    console.log('jvu: real VS Code rendering, annotations, offline OCR, persistence, and conflict protection passed.');
  } catch (error) {
    const window = await app.firstWindow();
    await fs.mkdir(path.join(root, 'artifacts'), { recursive: true });
    await window.screenshot({ path: path.join(root, 'artifacts', 'ui-failure.png') });
    console.error((await window.locator('body').innerText()).slice(-6000));
    throw error;
  } finally {
    await app.close();
    await fs.rm(books, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  }
})().catch(error => { console.error(error); process.exit(1); });
