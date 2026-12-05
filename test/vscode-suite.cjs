const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const vscode = require('vscode');
const manifest = require('../package.json');
exports.run = async () => {
  const extension = vscode.extensions.getExtension(`${manifest.publisher}.${manifest.name}`);
  assert.ok(extension, 'Extension is discoverable');
  await extension.activate();
  assert.ok(extension.isActive, 'Extension activates');
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'djvu-reader-'));
  try {
    const fixture = await fs.readFile(path.join(__dirname, 'fixtures', 'single.djvu'));
    for (const name of ['example.djvu', 'example.DJVU', 'example.djv']) {
      const file = path.join(directory, name);
      await fs.writeFile(file, fixture);
      await vscode.commands.executeCommand('vscode.open', vscode.Uri.file(file));
      // Opening the file by its normal association must choose our custom editor.
      const tab = vscode.window.tabGroups.activeTabGroup.activeTab;
      assert.equal(tab.input.viewType, 'djvuReader.viewer', `${name} uses DjVu Reader`);
      assert.deepEqual(await fs.readFile(file), fixture, 'Viewing leaves the file unchanged');
      await vscode.commands.executeCommand('workbench.action.closeActiveEditor');
    }
    console.log('DjVu Reader: VS Code activation, associations, and readonly integration passed.');
  } finally {
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    await fs.rm(directory, { recursive: true, force: true });
  }
};
