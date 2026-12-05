const vscode = require('vscode');
const manifest = require('../package.json');
exports.run = async () => {
  const extension = vscode.extensions.getExtension(`${manifest.publisher}.${manifest.name}`);
  if (!extension) throw new Error('DjVu Reader development extension is missing.');
  await extension.activate();
  await vscode.commands.executeCommand('vscode.openWith', vscode.Uri.file(process.env.DJVU_UI_BOOK), 'djvuReader.viewer');
  // Playwright drives the real editor and closes the application when checks finish.
  await new Promise(() => {});
};
