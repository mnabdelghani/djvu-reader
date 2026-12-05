const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { viewerHtml } = require('../src/html');
const root = path.resolve(__dirname, '..');
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1:3177');
  if (url.pathname === '/favicon.ico') { res.statusCode = 204; return res.end(); }
  if (url.pathname === '/') {
    const filename = path.basename(url.searchParams.get('file') || 'spec.djvu');
    let bytes, error;
    try {
      bytes = filename === 'invalid.djvu' ? Buffer.from('invalid') : filename === 'truncated.djvu' ? Buffer.from('AT&TFORMbroken') : fs.readFileSync(path.join(__dirname, 'fixtures', filename));
    } catch { error = 'Could not read the file.'; }
    let html = viewerHtml({ source: "'self'", asset: name => `/media/${name}`, maxBytes: Number(url.searchParams.get('limit')) || 268435456, name: 'DjVu test document' });
    const nonce = html.match(/nonce="([^"]+)"/)[1];
    const mock = `<script nonce="${nonce}">
      const identity = {name:${JSON.stringify(filename)}, sha256:'test-fingerprint'};
      let annotationState = JSON.parse(sessionStorage.getItem('annotations') || 'null') || {schemaVersion:1,document:identity,annotations:[],ocr:{}};
      let revision = 1;
      const send = message => setTimeout(() => window.postMessage(message, '*'), 0);
      const snapshot = () => ({state:annotationState, revision, filename:'book.annotations.json'});
      window.acquireVsCodeApi = () => ({
        getState: () => JSON.parse(sessionStorage.getItem('state') || 'null'),
        setState: state => sessionStorage.setItem('state', JSON.stringify(state)),
        postMessage: message => {
          if(message.type === 'load') {
            const bytes = Uint8Array.from(atob('${bytes?.toString('base64') || ''}'), c => c.charCodeAt(0)).buffer;
            send({type:'document', requestId:message.requestId, bytes, annotations:snapshot(), error:${JSON.stringify(error || null)}});
          } else if(message.type === 'annotate') {
            if(window.rejectSave) return send({type:'annotationResult',requestId:message.requestId,error:'Permission denied'});
            const op = message.operation;
            annotationState.annotations = annotationState.annotations.filter(a => a.id !== (op.annotation?.id || op.id));
            if(op.type === 'put') annotationState.annotations.push(op.annotation);
            revision++; sessionStorage.setItem('annotations', JSON.stringify(annotationState));
            send({type:'annotations',...snapshot()}); send({type:'annotationResult', requestId:message.requestId});
          } else if(message.type === 'ocr') {
            window.lastOcrRequest = {...message,png:null};
            const result = {text:'Recognized sample text',language:message.languages.join('+'),zones:[{text:'Recognized',x:.2,y:.2,width:.3,height:.08}]};
            annotationState.ocr[message.page] = result; revision++; sessionStorage.setItem('annotations',JSON.stringify(annotationState));
            send({type:'annotations',...snapshot()}); send({type:'ocrResult',requestId:message.requestId,result});
          }
        }
      });</script>`;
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
