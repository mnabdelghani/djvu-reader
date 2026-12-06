'use strict';
const { randomBytes } = require('node:crypto');
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
function viewerHtml({ source, asset, maxBytes, name }) {
  const nonce = randomBytes(18).toString('base64');
  const e = escapeHtml;
  const symbols = [['±', 'plus or minus'], ['−', 'minus'], ['×', 'times'], ['÷', 'divided by'], ['≠', 'not equal'], ['≈', 'approximately equal'], ['≤', 'less than or equal'], ['≥', 'greater than or equal'], ['√', 'square root'], ['∑', 'sum'], ['∏', 'product'], ['∫', 'integral'], ['∞', 'infinity'], ['∂', 'partial derivative'], ['∇', 'nabla'], ['π', 'pi'], ['α', 'alpha'], ['β', 'beta'], ['θ', 'theta'], ['λ', 'lambda'], ['∈', 'element of'], ['∀', 'for all'], ['∃', 'there exists'], ['→', 'right arrow'], ['²', 'squared'], ['₁', 'subscript one']];
  const icons = {
    hand: '<path d="M8 13V6a2 2 0 0 1 4 0v5-7a2 2 0 0 1 4 0v7-4a2 2 0 0 1 4 0v8c0 4-3 7-7 7h-1c-2 0-4-1-5-3l-4-6a2 2 0 0 1 3-2l2 2Z"/>',
    select: '<path d="m5 3 14 10-7 1-3 7Z"/>',
    highlight: '<path d="m8 15 7-11 5 3-7 11Z M8 15l5 3-5 3-3-2Z M3 23h18"/>',
    underline: '<path d="M6 3v8a6 6 0 0 0 12 0V3 M4 22h16"/>',
    comment: '<path d="M4 3h16v13H9l-5 5Z M8 7h8 M8 11h5"/>',
    pages: '<rect x="7" y="3" width="13" height="17" rx="1"/><path d="M4 6v17h13 M10 8h7 M10 12h7"/>',
    bookmark: '<path d="M6 3h12v19l-6-4-6 4Z"/>',
    search: '<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
    width: '<rect x="3" y="5" width="18" height="14" rx="1"/><path d="M3 12h18 M7 9l-3 3 3 3 M17 9l3 3-3 3"/>',
    fit: '<rect x="7" y="4" width="10" height="16" rx="1"/><path d="M5 2H2v5 M19 2h3v5 M2 17v5h3 M19 22h3v-5"/>',
    rotate: '<path d="M20 10a8 8 0 1 0-2 8 M20 3v7h-7"/>',
    reload: '<path d="M20 10a8 8 0 0 0-14-5L3 8 M3 3v5h5 M4 14a8 8 0 0 0 14 5l3-3 M21 21v-5h-5"/>',
    close: '<path d="m6 6 12 12 M6 18 18 6"/>',
    first: '<path d="M5 5v14 m13-14-7 7 7 7"/>',
    prev: '<path d="m15 5-7 7 7 7"/>',
    next: '<path d="m9 5 7 7-7 7"/>',
    last: '<path d="M19 5v14 M6 5l7 7-7 7"/>',
  };
  const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
  return `<!doctype html>
<html lang="en"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src ${e(source)} 'unsafe-inline'; img-src ${e(source)} blob: data:; connect-src 'none'; worker-src blob:;">
<link rel="stylesheet" href="${e(asset('viewer.css'))}">
<title>jvu</title></head>
<body data-max-bytes="${maxBytes}">
<header>
<div class="titlebar"><div class="brand"><img class="brandIcon" src="${e(asset('jvu-icon.png'))}" width="24" height="24" alt=""><strong>jvu</strong><span id="filename" title="${e(name)}">${e(name)}</span></div>
<div class="quickActions"><button id="textToggle" title="Find text and OCR (Ctrl+F)" aria-label="Text and search" aria-expanded="false">${icon('search')}<span>Find & OCR</span></button><button id="notesToggle" title="Comments and annotations" aria-expanded="false">${icon('comment')}<span>Comments</span><span id="noteCount" class="badge" hidden>0</span></button><button id="reload" class="iconButton" title="Reload document" aria-label="Reload document">${icon('reload')}</button></div></div>
<div class="tabbar"><div role="tablist" aria-label="Reader tools"><button id="homeTab" role="tab" data-tab="home" aria-controls="ribbon" aria-selected="true">Home</button><button id="commentTab" role="tab" data-tab="comment" aria-controls="ribbon" aria-selected="false" tabindex="-1">Comment</button><button id="viewTab" role="tab" data-tab="view" aria-controls="ribbon" aria-selected="false" tabindex="-1">View</button></div><button id="ribbonToggle" class="iconButton" title="Collapse tools (Ctrl+F1)" aria-label="Collapse tools" aria-expanded="true">⌃</button></div>
<div id="ribbon" role="tabpanel" aria-labelledby="homeTab">
<div class="toolGroup" data-tabs="home comment"><div class="toolRow"><button id="handTool" class="toolButton" title="Hand tool (H). Hold Space for temporary panning." aria-pressed="false">${icon('hand')}<span>Hand</span></button><button id="selectTool" class="toolButton" title="Select text (V)" aria-pressed="true">${icon('select')}<span>Select</span></button></div><span class="groupLabel">Read</span></div>
<div class="toolGroup" data-tabs="home"><div class="toolRow"><button id="fitWidth" class="toolButton" title="Fit width">${icon('width')}<span>Fit width</span></button><button id="fitPage" class="toolButton" title="Fit page (0)">${icon('fit')}<span>Fit page</span></button></div><span class="groupLabel">Page fit</span></div>
<div class="toolGroup" data-tabs="home comment"><div class="toolRow"><button id="highlightSelection" class="toolButton" title="Highlight selected text, or drag an area">${icon('highlight')}<span>Highlight</span></button><button id="underlineSelection" class="toolButton" title="Underline selected text, or drag an area">${icon('underline')}<span>Underline</span></button><button id="commentSelection" class="toolButton" title="Comment on selected text, or click a page">${icon('comment')}<span>Note</span></button></div><span class="groupLabel">Annotate</span></div>
<div class="toolGroup" data-tabs="comment" hidden><div class="toolRow annotationSettings"><label>Tool <select id="annotationTool" aria-label="Annotation tool"><option value="select">Select text</option><option value="hand">Hand</option><option value="highlight">Highlight area</option><option value="underline">Underline area</option><option value="comment">Comment</option></select></label><label>Color <select id="annotationColor" aria-label="Annotation color"><option value="yellow">Yellow</option><option value="green">Green</option><option value="pink">Pink</option><option value="blue">Blue</option></select></label><label title="Turn off for precise rectangles around equations or diagrams"><input id="snapToText" type="checkbox" checked> Snap to text</label></div><span class="groupLabel">Annotation options</span></div>
<div class="toolGroup" data-tabs="view" hidden><div class="toolRow"><button id="viewFitWidth" class="toolButton">${icon('width')}<span>Fit width</span></button><button id="viewFitPage" class="toolButton">${icon('fit')}<span>Fit page</span></button><button id="actualPixels" class="toolButton" title="Show source pixels at their native size"><span class="textIcon">1:1</span><span>Actual pixels</span></button></div><span class="groupLabel">Magnification</span></div>
<div class="toolGroup" data-tabs="view" hidden><div class="toolRow"><label>Contrast <input id="contrast" aria-label="Contrast" type="range" min="80" max="180" value="100"></label><button id="resetClarity">Reset</button></div><span class="groupLabel">Scan clarity</span></div>
<div class="toolGroup" data-tabs="view" hidden><div class="toolRow"><button id="readMode" class="toolButton" title="Hide panels and tools; Escape to return">${icon('pages')}<span>Reading mode</span></button></div><span class="groupLabel">Workspace</span></div>
</div></header>
<main>
<nav class="navigationRail" aria-label="Document navigation"><button id="thumbnailsToggle" class="iconButton" title="Page thumbnails" aria-label="Toggle page thumbnails" aria-expanded="false">${icon('pages')}</button><button id="outlineToggle" class="iconButton" title="Bookmarks" aria-label="Toggle bookmarks" aria-expanded="false">${icon('bookmark')}</button></nav>
<aside id="thumbnailsPanel" class="leftPanel" hidden aria-label="Page thumbnails"><div class="panelHeading"><h2>Pages</h2><button class="iconButton" data-close="thumbnails" aria-label="Close page thumbnails">${icon('close')}</button></div><div id="thumbnailList" role="list" aria-label="Document pages"></div></aside>
<aside id="outlinePanel" class="leftPanel" hidden aria-label="Document bookmarks"><div class="panelHeading"><h2>Bookmarks</h2><button class="iconButton" data-close="outline" aria-label="Close bookmarks">${icon('close')}</button></div><div id="outline">No bookmarks in this document.</div></aside>
<section id="viewport" tabindex="0" aria-label="Document pages"><div id="pages"></div><article id="reader" hidden><h2 id="readerHeading"></h2><p class="mathNotice">OCR may misread mathematical symbols and equation layout. Check formulas against the original page.</p><button id="viewOriginal">View original page</button><pre id="readerText" dir="auto"></pre></article><div id="welcome">Opening document…</div></section>
<aside id="notesPanel" hidden aria-label="Annotations"><div class="panelHeading"><h2>Comments</h2><button class="iconButton" data-close="notes" aria-label="Close comments">${icon('close')}</button></div><p id="annotationHelp">Highlights, underlines, and notes. Click a mark on the page to edit its comment.</p><div id="notesList"></div></aside>
<aside id="textPanel" hidden aria-label="OCR text and search"><div class="panelHeading"><h2>Find & OCR</h2><button class="iconButton" data-close="text" aria-label="Close text and search">${icon('close')}</button></div><form id="searchForm"><input id="query" type="search" aria-label="Search document text" placeholder="Search document text"><button id="searchButton" type="submit">Find</button></form><button id="cancelSearch" hidden>Stop search</button><p id="searchStatus" role="status"></p><div id="results"></div>
<details id="ocrOptions"><summary>Offline OCR</summary><fieldset id="languages"><legend>Languages</legend><label><input type="checkbox" value="eng" checked> English</label><label><input type="checkbox" value="fra"> French</label><label><input type="checkbox" value="ara"> Arabic</label><label><input type="checkbox" value="rus"> Russian</label><label><input type="checkbox" value="deu"> German</label></fieldset><label class="auto-ocr"><input type="checkbox" id="autoOcr"> Automatically OCR pages without text as I read</label><div class="ocrActions"><button id="ocrPage">OCR this page</button><button id="ocrAll">OCR missing pages</button><button id="ocrCancel" hidden>Stop OCR</button></div><p class="mathNotice">Math symbols may be misread. This OCR does not convert equations to LaTeX; use the original page to check formulas.</p><p id="ocrStatus" role="status">OCR runs locally. Results are saved with annotations.</p></details>
<h3>Reading font</h3><div class="readingOptions"><select id="readerFont" aria-label="Reading font"><option value="sans-serif">Sans serif</option><option value="serif">Serif</option><option value="monospace">Monospace</option></select><input id="readerSize" type="number" min="14" max="40" value="20" aria-label="Reading font size"></div><button id="openReader">Open text reading view</button>
<h3 id="textHeading">Page text</h3><pre id="pageText" dir="auto">No OCR text on this page.</pre></aside>
</main>
<footer>
<div class="pageNavigation" role="group" aria-label="Page navigation"><button id="first" class="iconButton" title="First page (Home)" aria-label="First page" disabled>${icon('first')}</button><button id="prev" class="iconButton" title="Previous page (Left arrow)" aria-label="Previous page" disabled>${icon('prev')}</button><label class="page-label"><span class="srOnly">Page</span><input id="page" type="number" min="1" value="1" aria-label="Page number" disabled></label><span id="pageCount">/ —</span><button id="next" class="iconButton" title="Next page (Right arrow)" aria-label="Next page" disabled>${icon('next')}</button><button id="last" class="iconButton" title="Last page (End)" aria-label="Last page" disabled>${icon('last')}</button></div>
<div class="statusMessages"><span id="status" role="status" aria-live="polite">Loading…</span><span id="saveStatus" role="status">Annotations save beside the document</span></div>
<div class="viewControls"><select id="viewMode" aria-label="View mode"><option value="continuous">Continuous</option><option value="single">Single page</option><option value="text">Text view</option></select><button id="rotate" class="iconButton" title="Rotate clockwise (R)" aria-label="Rotate clockwise">${icon('rotate')}</button><button id="zoomOut" class="iconButton" title="Zoom out (-)" aria-label="Zoom out">−</button><select id="zoom" aria-label="Zoom"><option value="width">Fit width</option><option value="page" selected>Fit page</option><option value="0.5">50%</option><option value="0.75">75%</option><option value="1">100%</option><option value="1.5">150%</option><option value="2">200%</option><option value="3">300%</option><option value="4">400%</option></select><button id="zoomIn" class="iconButton" title="Zoom in (+)" aria-label="Zoom in">+</button></div>
</footer>
<button id="exitReadMode" hidden>Exit reading mode <kbd>Esc</kbd></button>
<dialog id="commentDialog"><form id="commentForm"><h2 id="commentTitle">Comment</h2><p id="commentQuote"></p><label for="commentInput">Your comment</label><textarea id="commentInput" rows="6" maxlength="10000" dir="auto"></textarea><details id="mathSymbols"><summary>Insert math symbol</summary><div class="mathSymbols" role="group" aria-label="Math symbols">${symbols.map(([symbol, name]) => `<button type="button" data-symbol="${e(symbol)}" title="${e(name)}" aria-label="Insert ${e(name)}">${e(symbol)}</button>`).join('')}</div><p class="mathNotice">Symbols and LaTeX can be saved as plain-text comments. Formula rendering and equation OCR are not included.</p></details><p id="commentError" role="alert"></p><div class="dialogActions"><button id="commentCancel" type="button">Cancel</button><button id="commentSave" type="submit">Save</button></div></form></dialog>
<script nonce="${nonce}" src="${e(asset('djvu.js'))}"></script>
<script nonce="${nonce}" src="${e(asset('viewer.js'))}"></script>
</body></html>`;
}
module.exports = { viewerHtml, escapeHtml };
