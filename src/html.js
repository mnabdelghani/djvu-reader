'use strict';
const { randomBytes } = require('node:crypto');
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
function viewerHtml({ source, asset, maxBytes, name }) {
  const nonce = randomBytes(18).toString('base64');
  const e = escapeHtml;
  const symbols = [['±', 'plus or minus'], ['−', 'minus'], ['×', 'times'], ['÷', 'divided by'], ['≠', 'not equal'], ['≈', 'approximately equal'], ['≤', 'less than or equal'], ['≥', 'greater than or equal'], ['√', 'square root'], ['∑', 'sum'], ['∏', 'product'], ['∫', 'integral'], ['∞', 'infinity'], ['∂', 'partial derivative'], ['∇', 'nabla'], ['π', 'pi'], ['α', 'alpha'], ['β', 'beta'], ['θ', 'theta'], ['λ', 'lambda'], ['∈', 'element of'], ['∀', 'for all'], ['∃', 'there exists'], ['→', 'right arrow'], ['²', 'squared'], ['₁', 'subscript one']];
  return `<!doctype html>
<html lang="en"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src ${e(source)} 'unsafe-inline'; img-src ${e(source)} blob: data:; connect-src 'none'; worker-src blob:;">
<link rel="stylesheet" href="${e(asset('viewer.css'))}">
<title>DjVu Atlas</title></head>
<body data-max-bytes="${maxBytes}">
<header><div class="brand"><img class="brandIcon" src="${e(asset('atlas-icon.png'))}" width="28" height="28" alt=""><span>DjVu Atlas</span><span id="filename" title="${e(name)}">${e(name)}</span></div>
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
<select id="viewMode" aria-label="View mode"><option value="continuous">Continuous scroll</option><option value="single">Single page</option><option value="text">Text reading view</option></select>
<span class="spacer"></span>
<button id="notesToggle" aria-expanded="false">Annotations</button>
<button id="textToggle" title="OCR text and search (T)" aria-expanded="false">Text & search</button>
<button id="reload" title="Reload document" aria-label="Reload document">⟳</button>
</div>
<div class="toolbar secondary" role="toolbar" aria-label="Annotation and clarity controls">
<label>Tool <select id="annotationTool" aria-label="Annotation tool"><option value="select">Select text</option><option value="highlight">Highlight area</option><option value="underline">Underline area</option><option value="comment">Comment</option></select></label>
<button id="highlightSelection" title="Highlight selected text, or drag an area">Highlight</button><button id="underlineSelection" title="Underline selected text, or drag an area">Underline</button><button id="commentSelection" title="Comment on selected text, or click a page">Comment</button>
<select id="annotationColor" aria-label="Annotation color"><option value="yellow">Yellow</option><option value="green">Green</option><option value="pink">Pink</option><option value="blue">Blue</option></select>
<label title="Turn off to mark an exact area around an equation or diagram"><input id="snapToText" type="checkbox" checked> Snap to text</label>
<span class="divider"></span><label>Contrast <input id="contrast" aria-label="Contrast" type="range" min="80" max="180" value="100"></label><button id="resetClarity">Reset</button>
<button id="actualPixels" title="Show each source pixel at its native size">Actual pixels</button>
</div></header>
<main>
<aside id="outlinePanel" hidden aria-label="Document bookmarks"><h2>Bookmarks</h2><div id="outline">No bookmarks in this document.</div></aside>
<section id="viewport" tabindex="0" aria-label="Document pages"><div id="pages"></div><article id="reader" hidden><h2 id="readerHeading"></h2><p class="mathNotice">OCR may misread mathematical symbols and equation layout. Check formulas against the original page.</p><button id="viewOriginal">View original page</button><pre id="readerText" dir="auto"></pre></article><div id="welcome">Opening document…</div></section>
<aside id="notesPanel" hidden aria-label="Annotations"><h2>Annotations</h2><p id="annotationHelp">Select text and click Highlight or Underline, or choose an area tool and drag on the page. Click a mark to edit its comment.</p><div id="notesList"></div></aside>
<aside id="textPanel" hidden aria-label="OCR text and search"><h2>Text & search</h2><form id="searchForm"><input id="query" type="search" aria-label="Search document text" placeholder="Search document text"><button id="searchButton" type="submit">Find</button></form><button id="cancelSearch" hidden>Stop search</button><p id="searchStatus" role="status"></p><div id="results"></div>
<details id="ocrOptions" open><summary>Offline OCR</summary><fieldset id="languages"><legend>Languages</legend><label><input type="checkbox" value="eng" checked> English</label><label><input type="checkbox" value="fra"> French</label><label><input type="checkbox" value="ara"> Arabic</label><label><input type="checkbox" value="rus"> Russian</label><label><input type="checkbox" value="deu"> German</label></fieldset><label class="auto-ocr"><input type="checkbox" id="autoOcr"> Automatically OCR pages without text as I read</label><div class="ocrActions"><button id="ocrPage">OCR this page</button><button id="ocrAll">OCR missing pages</button><button id="ocrCancel" hidden>Stop OCR</button></div><p class="mathNotice">Math symbols may be misread. This OCR does not convert equations to LaTeX; use the original page to check formulas.</p><p id="ocrStatus" role="status">OCR runs locally. Results are saved with annotations.</p></details>
<h3>Reading font</h3><div class="readingOptions"><select id="readerFont" aria-label="Reading font"><option value="sans-serif">Sans serif</option><option value="serif">Serif</option><option value="monospace">Monospace</option></select><input id="readerSize" type="number" min="14" max="40" value="20" aria-label="Reading font size"></div><button id="openReader">Open text reading view</button>
<h3 id="textHeading">Page text</h3><pre id="pageText" dir="auto">No OCR text on this page.</pre></aside>
</main>
<footer><span id="status" role="status" aria-live="polite">Loading…</span><span id="saveStatus" role="status">Annotations save beside the document</span></footer>
<dialog id="commentDialog"><form id="commentForm"><h2 id="commentTitle">Comment</h2><p id="commentQuote"></p><label for="commentInput">Your comment</label><textarea id="commentInput" rows="6" maxlength="10000" dir="auto"></textarea><details id="mathSymbols"><summary>Insert math symbol</summary><div class="mathSymbols" role="group" aria-label="Math symbols">${symbols.map(([symbol, name]) => `<button type="button" data-symbol="${e(symbol)}" title="${e(name)}" aria-label="Insert ${e(name)}">${e(symbol)}</button>`).join('')}</div><p class="mathNotice">Symbols and LaTeX can be saved as plain-text comments. Formula rendering and equation OCR are not included.</p></details><p id="commentError" role="alert"></p><div class="dialogActions"><button id="commentCancel" type="button">Cancel</button><button id="commentSave" type="submit">Save</button></div></form></dialog>
<script nonce="${nonce}" src="${e(asset('djvu.js'))}"></script>
<script nonce="${nonce}" src="${e(asset('viewer.js'))}"></script>
</body></html>`;
}
module.exports = { viewerHtml, escapeHtml };
