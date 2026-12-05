const { test } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const { viewerHtml } = require('../src/html');
const registered = [];
let fileSize = 100;
const uri = path => ({ path, fsPath: path, with: update => uri(update.path || path), toString: () => `file://${path}` });
const mock = {
  Uri: { joinPath: (base, ...parts) => uri([base.path, ...parts].join('/')) },
  workspace: { getConfiguration: () => ({ get: () => 1 }), fs: { stat: async () => ({ size: fileSize }) } },
  window: { registerCustomEditorProvider: (...args) => { registered.push(args); return { dispose() {} }; } },
  commands: { registerCommand: () => ({ dispose() {} }) },
};
const original = Module._load;
Module._load = function(name, ...args) { return name === 'vscode' ? mock : original.call(this, name, ...args); };
const { activate, DjVuProvider } = require('../src/extension');
Module._load = original;
const context = { extensionUri: uri('/extension'), subscriptions: [] };
test('registers the readonly editor and supports split editors', () => {
  activate(context);
  assert.equal(registered[0][0], 'djvuReader.viewer');
  assert.equal(registered[0][2].supportsMultipleEditorsPerDocument, true);
});
test('allows only extension media as webview resources', async () => {
  const provider = new DjVuProvider(context);
  const document = provider.openCustomDocument(uri('/books/unsafe"<script>.djvu'));
  const panel = { onDidDispose() {}, webview: { onDidReceiveMessage: () => ({ dispose() {} }), cspSource: 'https://webview.test', asWebviewUri: x => x } };
  await provider.resolveCustomEditor(document, panel, { isCancellationRequested: false });
  assert.deepEqual(panel.webview.options.localResourceRoots.map(x => x.path), ['/extension/media']);
  assert.ok(panel.webview.html.includes('&quot;&lt;script&gt;'));
  assert.ok(!panel.webview.html.includes('unsafe"<script>'));
});
test('rejects oversized documents before exposing a resource URI', async () => {
  fileSize = 2 * 1024 * 1024;
  const panel = { onDidDispose() {}, webview: { onDidReceiveMessage: () => ({ dispose() {} }) } };
  const provider = new DjVuProvider(context);
  await provider.resolveCustomEditor(provider.openCustomDocument(uri('/large.djvu')), panel, { isCancellationRequested: false });
  assert.match(panel.webview.html, /exceeds the configured size limit/);
  fileSize = 100;
});
test('CSP excludes remote scripts and eval; document strings are escaped', () => {
  const html = viewerHtml({ source: 'https://resources.test', asset: n => '/' + n, file: '/a&b.djvu', maxBytes: 100, name: '<img src=x onerror=alert(1)>' });
  assert.match(html, /default-src 'none'/); assert.match(html, /worker-src blob:/);
  assert.ok(!html.includes('unsafe-eval')); assert.ok(!html.includes('<img src=x'));
  assert.ok(html.includes("connect-src 'none'"));
});
