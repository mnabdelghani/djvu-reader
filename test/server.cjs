const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { viewerHtml } = require('../src/html');
const root = path.resolve(__dirname, '..');
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1:3177');
  if (url.pathname === '/') {
    let html = viewerHtml({ source: "'self'", asset: name => `/media/${name}`, file: `/test/fixtures/${url.searchParams.get('file') || 'spec.djvu'}`, maxBytes: Number(url.searchParams.get('limit')) || 268435456, name: 'DjVu test document' });
    const nonce = html.match(/nonce="([^"]+)"/)[1];
    const mock = `<script nonce="${nonce}">window.acquireVsCodeApi = () => ({getState: () => JSON.parse(sessionStorage.getItem('state') || 'null'), setState: state => {sessionStorage.setItem('state', JSON.stringify(state));}});</script>`;
    html = html.replace('<script nonce=', mock + '<script nonce=');
    res.setHeader('Content-Type', 'text/html'); return res.end(html);
  }
  if (url.pathname === '/test/fixtures/invalid.djvu') return res.end('not a djvu document');
  if (url.pathname === '/test/fixtures/truncated.djvu') return res.end('AT&TFORMbroken');
  const file = path.resolve(root, '.' + decodeURIComponent(url.pathname));
  if (!file.startsWith(root + path.sep)) { res.statusCode = 403; return res.end(); }
  fs.readFile(file, (error, data) => {
    if (error) { res.statusCode = 404; return res.end('Not found'); }
    res.setHeader('Content-Type', file.endsWith('.js') ? 'application/javascript' : file.endsWith('.css') ? 'text/css' : 'application/octet-stream');
    res.setHeader('Content-Length', data.length); res.end(data);
  });
});
server.listen(3177, '127.0.0.1');
