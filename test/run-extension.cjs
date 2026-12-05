const path = require('node:path');
const { runTests } = require('@vscode/test-electron');
// Some editor terminals inherit this flag; it prevents Electron from starting its UI.
delete process.env.ELECTRON_RUN_AS_NODE;
runTests({
  extensionDevelopmentPath: path.resolve(__dirname, '..'),
  extensionTestsPath: path.resolve(__dirname, 'vscode-suite.cjs'),
  launchArgs: ['--disable-gpu', '--no-sandbox', '--skip-welcome', '--skip-release-notes'],
}).catch(error => { console.error(error); process.exit(1); });
