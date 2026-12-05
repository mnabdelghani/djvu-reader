'use strict';
const vscode = require('vscode');
const { viewerHtml, escapeHtml } = require('./html');
const { SidecarStore } = require('./sidecar');
const { OcrService, unrotate } = require('./ocr');
const VIEW_TYPE = 'djvuReader.viewer';

class DjVuProvider {
  constructor(context) { this.context = context; }
  openCustomDocument(uri) {
    const store = new SidecarStore(uri, vscode.workspace.fs);
    const ocr = new OcrService(this.context.extensionUri.fsPath);
    const panels = new Set();
    return { uri, store, ocr, panels, dispose() { void ocr.cancel(); } };
  }
  async resolveCustomEditor(document, panel, token) {
    const media = vscode.Uri.joinPath(this.context.extensionUri, 'media');
    panel.webview.options = { enableScripts: true, localResourceRoots: [media] };
    const uri = document.uri;
    document.panels.add(panel);
    const broadcast = () => { for (const target of document.panels) void target.webview.postMessage({ type: 'annotations', ...document.store.snapshot() }); };
    let disposed = false, reading = false, pending;
    const maxBytes = vscode.workspace.getConfiguration('djvuReader', uri).get('maxFileSizeMB', 256) * 1024 * 1024;
    const listener = panel.webview.onDidReceiveMessage(message => {
      if (!message || typeof message !== 'object') return;
      if (message.type === 'load' && Number.isSafeInteger(message.requestId) && message.requestId > 0) {
        pending = message.requestId; void sendDocument();
      } else if (message.type === 'annotate' && typeof message.requestId === 'string') {
        void (async () => {
          try { await document.store.apply(message.operation, message.fingerprint, message.revision); broadcast(); await panel.webview.postMessage({ type: 'annotationResult', requestId: message.requestId }); }
          catch (error) { broadcast(); await panel.webview.postMessage({ type: 'annotationResult', requestId: message.requestId, error: error.message }); }
        })();
      } else if (message.type === 'cancelOcr') { void document.ocr.cancel(panel); }
      else if (message.type === 'ocr' && typeof message.requestId === 'string') {
        void (async () => {
          try {
            if (message.fingerprint !== document.store.identity?.sha256 || !(message.png instanceof ArrayBuffer) || !Number.isInteger(message.page) || message.page < 1 || message.page > 99999) throw new Error('Invalid OCR request. Reload the document.');
            const recognized = await document.ocr.recognize(Buffer.from(message.png), message.languages, panel, info => {
              if (!disposed) void panel.webview.postMessage({ type: 'ocrProgress', requestId: message.requestId, status: info.status, progress: info.progress });
            });
            const result = unrotate(recognized, message.rotation ?? 0);
            let error;
            try { await document.store.saveOcr(message.page, result, message.fingerprint); broadcast(); }
            catch (failure) { error = `OCR finished but could not be saved: ${failure.message}`; }
            if (!disposed) await panel.webview.postMessage({ type: 'ocrResult', requestId: message.requestId, result, error });
          } catch (error) { if (!disposed) await panel.webview.postMessage({ type: 'ocrResult', requestId: message.requestId, error: error.message }); }
        })();
      }
    });
    panel.onDidDispose(() => { disposed = true; pending = undefined; listener.dispose(); document.panels.delete(panel); void document.ocr.cancel(panel); });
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
            const annotations = await document.store.load(bytes);
            if (!disposed && pending === undefined) {
              broadcast();
              await panel.webview.postMessage({ type: 'document', requestId, annotations, bytes: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) });
            }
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
