const { _electron: electron } = require('playwright');
const { downloadAndUnzipVSCode } = require('@vscode/test-electron');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');

(async () => {
  const root = path.resolve(__dirname, '..');
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'djvu-ui-'));
  await fs.mkdir(path.join(profile, 'User'));
  await fs.writeFile(path.join(profile, 'User', 'settings.json'), JSON.stringify({
    'workbench.startupEditor': 'none', 'chat.disableAIFeatures': true,
    'telemetry.telemetryLevel': 'off', 'workbench.enableExperiments': false,
    'security.workspace.trust.enabled': false,
  }));
  const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
  const app = await electron.launch({
    executablePath: await downloadAndUnzipVSCode(), env, timeout: 60000,
    args: ['--no-sandbox', '--disable-gpu', '--skip-welcome', '--skip-release-notes',
      '--disable-workspace-trust', '--user-data-dir=' + profile,
      '--extensions-dir=' + path.join(profile, 'extensions'), '--extensionDevelopmentPath=' + root],
  });
  try {
    const window = await app.firstWindow();
    await window.locator('.monaco-workbench').waitFor({ timeout: 60000 });
    await window.keyboard.press('Control+p');
    await window.keyboard.type(path.join(root, 'test', 'fixtures', 'spec.djvu'));
    await window.keyboard.press('Enter');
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
    await fs.mkdir(path.join(root, 'artifacts'), { recursive: true });
    await window.screenshot({ path: path.join(root, 'artifacts', `vscode-${process.platform}.png`) });
    console.log('DjVu Reader: real VS Code webview rendering, navigation, and reload passed.');
  } finally {
    await app.close();
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  }
})().catch(error => { console.error(error); process.exit(1); });
