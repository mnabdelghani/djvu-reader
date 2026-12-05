'use strict';
const vscode = require('vscode');
const { viewerHtml, escapeHtml } = require('./html');
const VIEW_TYPE = 'djvuReader.viewer';

class DjVuProvider {
  constructor(context) { this.context = context; }
  openCustomDocument(uri) { return { uri, dispose() {} }; }
  async resolveCustomEditor(document, panel, token) {
    const media = vscode.Uri.joinPath(this.context.extensionUri, 'media');
    panel.webview.options = { enableScripts: true, localResourceRoots: [media] };
    const uri = document.uri;
    let disposed = false, reading = false, pending;
    const maxBytes = vscode.workspace.getConfiguration('djvuReader', uri).get('maxFileSizeMB', 256) * 1024 * 1024;
    const listener = panel.webview.onDidReceiveMessage(message => {
      if (message?.type !== 'load' || !Number.isSafeInteger(message.requestId) || message.requestId < 1) return;
      pending = message.requestId;
      void sendDocument();
    });
    panel.onDidDispose(() => { disposed = true; pending = undefined; listener.dispose(); });
    async function sendDocument() {
      if (reading || disposed) return;
      reading = true;
      try {
        while (pending !== undefined && !disposed) {
          const requestId = pending; pending = undefined;
          try {
            const stat = await vscode.workspace.fs.stat(uri);
            if (stat.size > maxBytes) throw new Error('The document exceeds the configured size limit.');
            const bytes = await vscode.workspace.fs.readFile(uri);
            if (bytes.byteLength > maxBytes) throw new Error('The document exceeds the configured size limit.');
            if (!disposed && pending === undefined) await panel.webview.postMessage({ type: 'document', requestId, bytes: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) });
          } catch (error) {
            if (!disposed && pending === undefined) await panel.webview.postMessage({ type: 'document', requestId, error: `Could not read the file. ${error.message}` });
          }
        }
      } finally { reading = false; }
    }
    try {
      const stat = await vscode.workspace.fs.stat(uri);
      if (token.isCancellationRequested) return;
      if (stat.size > maxBytes) throw new Error('This document exceeds the configured size limit. Increase DjVu Reader: Max File Size MB in Settings to open it.');
      panel.webview.html = viewerHtml({
        source: panel.webview.cspSource,
        asset: name => panel.webview.asWebviewUri(vscode.Uri.joinPath(media, name)).toString(),
        maxBytes,
        name: uri.path.split('/').pop(),
      });
    } catch (error) {
      panel.webview.html = `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src 'none'"></head><body><h1>Cannot open DjVu document</h1><p>${escapeHtml(error.message)}</p><p>Close and reopen the tab after fixing the problem.</p></body></html>`;
    }
  }
}

function activate(context) {
  context.subscriptions.push(vscode.window.registerCustomEditorProvider(VIEW_TYPE, new DjVuProvider(context), {
    webviewOptions: { retainContextWhenHidden: false }, supportsMultipleEditorsPerDocument: true,
  }));
  context.subscriptions.push(vscode.commands.registerCommand('djvuReader.open', async (uri) => {
    if (!uri) {
      const files = await vscode.window.showOpenDialog({ canSelectMany: false, filters: { DjVu: ['djvu', 'djv'] } });
      uri = files?.[0];
    }
    if (uri) await vscode.commands.executeCommand('vscode.openWith', uri, VIEW_TYPE);
  }));
}
module.exports = { activate, DjVuProvider };
