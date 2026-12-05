'use strict';
const { randomBytes } = require('node:crypto');
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
function viewerHtml({ source, asset, file, maxBytes, name }) {
  const nonce = randomBytes(18).toString('base64');
  const e = escapeHtml;
  return `<!doctype html>
<html lang="en"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src ${e(source)} 'unsafe-inline'; img-src ${e(source)} blob: data:; connect-src ${e(source)}; worker-src blob:;">
<link rel="stylesheet" href="${e(asset('viewer.css'))}">
<title>DjVu Reader</title></head>
<body data-file="${e(file)}" data-max-bytes="${maxBytes}">
<header><div class="brand"><span class="mark">D</span><span>DjVu Reader</span><span id="filename" title="${e(name)}">${e(name)}</span></div>
<div class="toolbar" role="toolbar" aria-label="Document controls">
<button id="outlineToggle" title="Bookmarks" aria-label="Toggle bookmarks" aria-expanded="false">☰</button>
<button id="prev" title="Previous page (Left arrow)" aria-label="Previous page" disabled>‹</button>
<label class="page-label">Page <input id="page" type="number" min="1" value="1" aria-label="Page number" disabled></label><span id="pageCount">/ —</span>
<button id="next" title="Next page (Right arrow)" aria-label="Next page" disabled>›</button>
<span class="divider"></span>
<button id="zoomOut" title="Zoom out (-)" aria-label="Zoom out">−</button>
<select id="zoom" aria-label="Zoom"><option value="width">Fit width</option><option value="page" selected>Fit page</option><option value="0.5">50%</option><option value="0.75">75%</option><option value="1">100%</option><option value="1.5">150%</option><option value="2">200%</option><option value="3">300%</option><option value="4">400%</option></select>
<button id="zoomIn" title="Zoom in (+)" aria-label="Zoom in">+</button>
<button id="rotate" title="Rotate clockwise (R)" aria-label="Rotate clockwise">↻</button>
<span class="spacer"></span>
<button id="textToggle" title="OCR text and search (T)" aria-expanded="false">Text & search</button>
<button id="reload" title="Reload document" aria-label="Reload document">⟳</button>
</div></header>
<main>
<aside id="outlinePanel" hidden aria-label="Document bookmarks"><h2>Bookmarks</h2><div id="outline">No bookmarks in this document.</div></aside>
<section id="viewport" tabindex="0" aria-label="Document page"><div id="paper"><canvas id="canvas" role="img" aria-label="DjVu page"></canvas></div><div id="welcome">Opening document…</div></section>
<aside id="textPanel" hidden aria-label="OCR text and search"><h2>Text & search</h2><form id="searchForm"><input id="query" type="search" aria-label="Search document text" placeholder="Search document text"><button id="searchButton" type="submit">Find</button></form><button id="cancelSearch" hidden>Stop search</button><p id="searchStatus" role="status"></p><div id="results"></div><h3 id="textHeading">Page text</h3><pre id="pageText">No OCR text on this page.</pre></aside>
</main>
<footer><span id="status" role="status" aria-live="polite">Loading…</span><span>Local · Read only</span></footer>
<script nonce="${nonce}" src="${e(asset('djvu.js'))}"></script>
<script nonce="${nonce}" src="${e(asset('viewer.js'))}"></script>
</body></html>`;
}
module.exports = { viewerHtml, escapeHtml };
