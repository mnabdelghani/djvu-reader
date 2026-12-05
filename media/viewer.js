/* global DjVu, acquireVsCodeApi */
'use strict';
(() => {
  const vscode = acquireVsCodeApi(), $ = id => document.getElementById(id), saved = vscode.getState() || {};
  const viewport = $('viewport'), colors = { yellow: '#ffd52a', green: '#50d678', pink: '#fb72bd', blue: '#59b8ff' };
  let page = Math.max(1, saved.page | 0), zoom = saved.zoom || 'page', rotation = [0, 90, 180, 270].includes(saved.rotation) ? saved.rotation : 0;
  let mode = ['continuous', 'single', 'text'].includes(saved.mode) ? saved.mode : 'continuous';
  let worker, controller, pendingDocument, generation = 0, total = 0, entries = [], ready = false, rendering = false;
  let snapshot = {}, temporaryOcr = {}, searchId = 0, ocrId = 0, ocrBusy = false, editing, scrollFrame, saveQueue = Promise.resolve();
  const requests = new Map();
  const languages = () => [...$('languages').querySelectorAll('input:checked')].map(input => input.value);
  function persist() {
    vscode.setState({ page, zoom, rotation, mode, snapToText: $('snapToText').checked, contrast: $('contrast').value, languages: languages(), autoOcr: $('autoOcr').checked,
      readerFont: $('readerFont').value, readerSize: $('readerSize').value,
      textOpen: !$('textPanel').hidden, outlineOpen: !$('outlinePanel').hidden, notesOpen: !$('notesPanel').hidden });
  }
  function status(text, error = false) { $('status').textContent = text; $('status').classList.toggle('error', error); }
  function saveStatus(text, error = false) { $('saveStatus').textContent = text; $('saveStatus').classList.toggle('error', error); }
  function task(promise, signal = controller.signal) {
    return new Promise((resolve, reject) => {
      const finish = (fn, value) => { clearTimeout(timer); signal.removeEventListener('abort', abort); fn(value); };
      const abort = () => finish(reject, new Error('Operation cancelled.'));
      const timer = setTimeout(() => finish(reject, new Error('Decoding took too long. The document may be damaged or too complex.')), 60000);
      signal.addEventListener('abort', abort, { once: true });
      promise.then(value => finish(resolve, value), error => finish(reject, error));
      if (signal.aborted) abort();
    });
  }
  function rpc(type, data) {
    const requestId = crypto.randomUUID();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { requests.delete(requestId); reject(new Error('The operation timed out. Reload to check saved changes.')); }, type === 'ocr' ? 200000 : 30000);
      requests.set(requestId, { resolve, reject, timer }); vscode.postMessage({ type, requestId, ...data });
    });
  }
  function acceptSnapshot(message) {
    snapshot = message;
    if (message.error) saveStatus(message.error, true);
    else saveStatus(`Annotations: ${message.filename || 'sidecar file'}`);
    for (const entry of entries) { drawMarks(entry); if (entry.rendered) drawText(entry); }
    notes(); updateText();
  }
  window.addEventListener('message', event => {
    const message = event.data;
    if (message?.type === 'document' && message.requestId === generation && pendingDocument) {
      const pending = pendingDocument; pendingDocument = null;
      if (message.error) pending.reject(new Error(message.error));
      else if (message.bytes instanceof ArrayBuffer) { if (message.annotations) acceptSnapshot(message.annotations); pending.resolve(message.bytes); }
      else pending.reject(new Error('The document could not be transferred to the viewer.'));
    } else if (message?.type === 'annotations') acceptSnapshot(message);
    else if (message?.type === 'ocrProgress' && requests.has(message.requestId)) {
      $('ocrStatus').textContent = `${message.status || 'Recognizing'} ${Math.round((message.progress || 0) * 100)}%`;
    } else if (['annotationResult', 'ocrResult'].includes(message?.type)) {
      const pending = requests.get(message.requestId); if (!pending) return;
      requests.delete(message.requestId); clearTimeout(pending.timer);
      if (message.error && !message.result) pending.reject(new Error(message.error)); else pending.resolve(message);
    }
  });
  function fail(error) {
    ready = false; worker?.terminate(); $('pages').replaceChildren(); $('reader').hidden = true;
    $('welcome').hidden = false; $('welcome').textContent = `Cannot display this document.\n${error?.message || String(error)}\nUse Reload to try again.`;
    status('Unable to display document', true); controls();
  }
  function controls() {
    $('prev').disabled = !ready || page <= 1; $('next').disabled = !ready || page >= total;
    $('page').disabled = !ready; $('page').value = page; $('page').max = total || 1; $('pageCount').textContent = `/ ${total || '—'}`;
    $('searchButton').disabled = !ready;
    for (const id of ['annotationTool', 'highlightSelection', 'underlineSelection', 'commentSelection']) $(id).disabled = !ready || mode === 'text';
    $('ocrPage').disabled = $('ocrAll').disabled = !ready || ocrBusy; $('ocrCancel').hidden = !ocrBusy;
  }
  function angle(entry) { return (entry.baseRotation + rotation) % 360; }
  function layout(keepPosition = true) {
    const active = entries[page - 1], relative = active ? viewport.scrollTop - active.frame.offsetTop : 0;
    $('zoom').querySelector('[data-custom]')?.remove();
    if (![...$('zoom').options].some(option => option.value === zoom)) {
      const option = new Option(zoom === 'pixels' ? 'Actual pixels' : `${Math.round(Number(zoom) * 100)}%`, zoom); option.dataset.custom = 'true'; $('zoom').add(option);
    }
    $('zoom').value = zoom; $('viewMode').value = mode;
    $('pages').hidden = mode === 'text'; $('reader').hidden = mode !== 'text';
    const availableWidth = Math.max(50, viewport.clientWidth - 48), availableHeight = Math.max(50, viewport.clientHeight - 48);
    let widest = availableWidth;
    for (const entry of entries) {
      const swapped = angle(entry) % 180 !== 0, w = swapped ? entry.height : entry.width, h = swapped ? entry.width : entry.height;
      entry.scale = zoom === 'width' ? availableWidth / w : zoom === 'page' ? Math.min(availableWidth / w, availableHeight / h) : zoom === 'pixels' ? 1 : Number(zoom) * 96 / entry.dpi;
      entry.frame.hidden = mode !== 'continuous' && entry.number !== page;
      entry.frame.style.width = `${w * entry.scale}px`; entry.frame.style.height = `${h * entry.scale}px`;
      entry.surface.style.width = `${entry.width * entry.scale}px`; entry.surface.style.height = `${entry.height * entry.scale}px`;
      entry.surface.style.transform = `translate(-50%, -50%) rotate(${angle(entry)}deg)`;
      entry.textLayer.style.width = `${entry.width}px`; entry.textLayer.style.height = `${entry.height}px`; entry.textLayer.style.transform = `scale(${entry.scale})`;
      entry.canvas.style.filter = `contrast(${Number($('contrast').value) / 100})`;
      if (!entry.frame.hidden) widest = Math.max(widest, w * entry.scale);
    }
    $('pages').style.width = `${widest}px`;
    if (keepPosition && active && mode === 'continuous') viewport.scrollTop = active.frame.offsetTop + relative;
    controls();
  }
  const cached = entry => temporaryOcr[entry.number] || snapshot.state?.ocr?.[entry.number];
  const pageData = entry => cached(entry) || { text: entry.text || '', zones: entry.zones || [] };
  function updateText() {
    const entry = entries[page - 1]; if (!entry) return;
    const text = pageData(entry).text || 'No OCR text on this page. Choose languages and run OCR to recognize this scan.';
    $('pageText').textContent = $('readerText').textContent = text;
    $('textHeading').textContent = $('readerHeading').textContent = `Page ${page} text`;
  }
  function drawText(entry) {
    entry.textLayer.replaceChildren();
    const fragment = document.createDocumentFragment();
    for (const [index, zone] of pageData(entry).zones.entries()) {
      const span = document.createElement('span'); span.className = 'textZone'; span.dataset.zone = index;
      span.textContent = zone.text; span.dir = 'auto';
      span.style.left = `${zone.x * entry.width}px`; span.style.top = `${zone.y * entry.height}px`; span.style.fontSize = `${zone.height * entry.height}px`;
      // Keep the selection box aligned to the source word, independent of installed fonts.
      const context = measureCanvas.getContext('2d'); context.font = `${zone.height * entry.height}px sans-serif`;
      const measured = context.measureText(zone.text).width || 1;
      span.style.transform = `scaleX(${zone.width * entry.width / measured})`;
      fragment.append(span);
    }
    entry.textLayer.append(fragment);
  }
  const measureCanvas = document.createElement('canvas');
  function makeEntry(size, index) {
    const entry = { ...size, dpi: size.dpi > 0 ? size.dpi : 300, baseRotation: size.rotation || 0, number: index + 1, text: undefined, zones: [], rendered: false };
    for (const [key, className, tag] of [['frame', 'pageFrame', 'div'], ['surface', 'pageSurface', 'div'], ['canvas', 'pageCanvas', 'canvas'], ['placeholder', 'pagePlaceholder', 'div'], ['textLayer', 'textLayer', 'div'], ['marks', 'annotationLayer', 'div']]) {
      entry[key] = document.createElement(tag); entry[key].className = className;
    }
    entry.frame.dataset.page = entry.number; entry.frame.setAttribute('aria-label', `Page ${entry.number}`);
    entry.canvas.width = entry.canvas.height = 0;
    entry.placeholder.textContent = `Page ${entry.number}`;
    entry.surface.append(entry.canvas, entry.textLayer, entry.marks); entry.frame.append(entry.surface, entry.placeholder);
    entry.surface.addEventListener('pointerdown', event => startDraw(event, entry));
    $('pages').append(entry.frame); return entry;
  }
  async function textFor(entry, currentWorker = worker, signal = controller.signal) {
    if (entry.text !== undefined) return;
    const [text, zones] = await task(currentWorker.run(currentWorker.doc.getPage(entry.number).getText(), currentWorker.doc.getPage(entry.number).getNormalizedTextZones()), signal);
    entry.text = text;
    entry.zones = (zones || []).map(zone => ({ text: zone.text, x: zone.x / entry.width, y: (entry.height - zone.y - zone.height) / entry.height, width: zone.width / entry.width, height: zone.height / entry.height }))
      .filter(z => z.width > 0 && z.height > 0 && z.x >= 0 && z.y >= 0 && z.x + z.width <= 1.00001 && z.y + z.height <= 1.00001);
  }
  function checkSize(entry) {
    if (!Number.isFinite(entry.width * entry.height) || entry.width <= 0 || entry.height <= 0 || entry.width * entry.height > 40000000) throw new Error('This page exceeds the 40-megapixel rendering limit.');
  }
  function setActive(number) {
    page = number;
    for (const entry of entries) { entry.canvas.removeAttribute('id'); entry.frame.removeAttribute('id'); }
    const entry = entries[page - 1]; entry.canvas.id = 'canvas'; entry.frame.id = 'paper';
    controls(); updateText(); persist();
    if (entry.rendered) status(`Page ${page} of ${total} · ${entry.width} × ${entry.height}`);
    else status(`Rendering page ${page}…`);
  }
  function evict() {
    for (const entry of entries) if (entry.rendered && (Math.abs(entry.number - page) > 1 || (mode !== 'continuous' && entry.number !== page))) {
      entry.canvas.width = entry.canvas.height = 0; entry.rendered = false; entry.textLayer.replaceChildren(); entry.placeholder.hidden = false;
    }
  }
  async function render() {
    if (rendering || !ready) return;
    rendering = true;
    const epoch = generation, currentWorker = worker, signal = controller.signal;
    try {
      while (epoch === generation && ready) {
        evict();
        const targets = mode === 'continuous' ? [page, page + 1, page - 1] : [page];
        const retainedPixels = entries.filter(e => e.rendered).reduce((sum, e) => sum + e.width * e.height, 0);
        const entry = targets.map(n => entries[n - 1]).find(e => e && !e.rendered && !e.error && (e.number === page || retainedPixels + e.width * e.height <= 48000000));
        if (!entry) break;
        try {
          checkSize(entry);
          if (entry.number === page && retainedPixels + entry.width * entry.height > 48000000) {
            for (const other of entries) if (other.rendered) { other.canvas.width = other.canvas.height = 0; other.rendered = false; other.textLayer.replaceChildren(); other.placeholder.hidden = false; }
          }
          await textFor(entry, currentWorker, signal);
          if (epoch !== generation) return;
          const pixels = await task(currentWorker.doc.getPage(entry.number).getImageData(false).run(), signal);
          if (epoch !== generation) return;
          // Decoder caches can otherwise grow while scrolling through a long book.
          await task(currentWorker.doc.getPage(entry.number).reset().run(), signal);
          if (epoch !== generation) return;
          if (Math.abs(entry.number - page) > 1) continue;
          entry.canvas.width = pixels.width; entry.canvas.height = pixels.height;
          entry.canvas.getContext('2d').putImageData(pixels, 0, 0);
          entry.canvas.setAttribute('aria-label', `Page ${entry.number} of ${total}`); entry.rendered = true; entry.placeholder.hidden = true;
          drawText(entry); drawMarks(entry);
          if (entry.number === page) { updateText(); status(`Page ${page} of ${total} · ${pixels.width} × ${pixels.height}`); maybeAutoOcr(entry); }
        } catch (error) {
          if (epoch !== generation) return;
          entry.error = error.message; entry.placeholder.textContent = error.message;
          if (entry.number === page) status(error.message, true);
        }
      }
    } finally { if (epoch === generation) rendering = false; }
  }
  function go(number) {
    if (!ready || !Number.isFinite(number)) return controls();
    setActive(Math.max(1, Math.min(total, Math.trunc(number)))); layout(false);
    viewport.scrollTop = mode === 'continuous' ? entries[page - 1].frame.offsetTop : 0;
    void render(); maybeAutoOcr(entries[page - 1]);
  }
  viewport.addEventListener('scroll', () => {
    if (scrollFrame || !ready || mode !== 'continuous') return;
    scrollFrame = requestAnimationFrame(() => {
      scrollFrame = null;
      const marker = viewport.scrollTop + Math.min(160, viewport.clientHeight / 3);
      let number = 1;
      for (const entry of entries) { if (entry.frame.offsetTop <= marker) number = entry.number; else break; }
      if (number !== page) { setActive(number); void render(); maybeAutoOcr(entries[page - 1]); }
    });
  });
  function toggle(panel, button) { $(panel).hidden = !$(panel).hidden; $(button).setAttribute('aria-expanded', String(!$(panel).hidden)); persist(); layout(); }
  function outline(items) {
    $('outline').replaceChildren(); let count = 0;
    function list(entries, depth = 0) {
      const ul = document.createElement('ul');
      for (const entry of entries || []) {
        if (++count > 5000 || depth > 20) break;
        const li = document.createElement('li'), button = document.createElement('button'); button.textContent = String(entry.description || 'Untitled bookmark');
        button.disabled = typeof entry.url !== 'string' || !entry.url.startsWith('#');
        button.onclick = async () => { const epoch = generation; try { const number = await task(worker.doc.getPageNumberByUrl(entry.url).run()); if (epoch === generation && number) go(number); } catch (error) { status(error.message, true); } };
        li.append(button); if (Array.isArray(entry.children)) li.append(list(entry.children, depth + 1)); ul.append(li);
      }
      return ul;
    }
    if (Array.isArray(items) && items.length) $('outline').append(list(items)); else $('outline').textContent = 'No bookmarks in this document.';
  }
  function stopSearch() { searchId++; $('cancelSearch').hidden = true; }
  async function search(event) {
    event.preventDefault(); stopSearch(); const query = $('query').value.trim().toLocaleLowerCase();
    $('results').replaceChildren(); $('searchStatus').textContent = ''; if (!ready || !query) return;
    const id = searchId, epoch = generation, currentWorker = worker, signal = controller.signal; let matches = 0;
    $('cancelSearch').hidden = false;
    try {
      for (const entry of entries) {
        if (id !== searchId || epoch !== generation) return;
        $('searchStatus').textContent = `Searching page ${entry.number} of ${total}…`;
        await textFor(entry, currentWorker, signal);
        if (id !== searchId || epoch !== generation) return;
        const text = pageData(entry).text, index = text.toLocaleLowerCase().indexOf(query);
        if (index !== -1) {
          matches++; const button = document.createElement('button');
          button.textContent = `Page ${entry.number} — ${text.slice(Math.max(0, index - 35), index + query.length + 75).replace(/\s+/g, ' ')}`;
          button.onclick = () => go(entry.number); $('results').append(button);
        }
        if (matches >= 200) break;
      }
      $('searchStatus').textContent = matches ? `${matches}${matches === 200 ? '+' : ''} matching pages` : 'No matches in embedded or cached OCR text. Use OCR missing pages for unrecognized scans.';
    } catch (error) { if (id === searchId && epoch === generation) $('searchStatus').textContent = error.message; }
    finally { if (id === searchId && epoch === generation) $('cancelSearch').hidden = true; }
  }
  function place(element, rect) { for (const [key, value] of Object.entries({ left: rect.x, top: rect.y, width: rect.width, height: rect.height })) element.style[key] = `${value * 100}%`; }
  function drawMarks(entry) {
    entry.marks.replaceChildren();
    for (const annotation of snapshot.state?.annotations || []) if (annotation.page === entry.number) {
      for (const rect of annotation.rects) {
        const mark = document.createElement('button'); mark.className = `annotationMark ${annotation.type}`; mark.dataset.id = annotation.id;
        mark.style.setProperty('--mark-color', colors[annotation.color]); place(mark, rect);
        mark.title = annotation.comment || annotation.quote || annotation.type; mark.setAttribute('aria-label', `${annotation.type}: ${mark.title}`);
        if (annotation.type === 'comment') mark.textContent = '✎';
        mark.onclick = event => { event.stopPropagation(); editComment(annotation); }; entry.marks.append(mark);
      }
    }
  }
  function notes() {
    $('notesList').replaceChildren();
    const annotations = snapshot.state?.annotations || [];
    if (!annotations.length) { $('notesList').textContent = 'No annotations yet.'; return; }
    for (const annotation of [...annotations].sort((a, b) => a.page - b.page)) {
      const card = document.createElement('div'); card.className = 'noteCard';
      const heading = document.createElement('strong'); heading.textContent = `Page ${annotation.page} · ${annotation.type}`; card.append(heading);
      if (annotation.quote) { const quote = document.createElement('p'); quote.className = 'noteQuote'; quote.textContent = annotation.quote; card.append(quote); }
      if (annotation.comment) { const comment = document.createElement('p'); comment.textContent = annotation.comment; card.append(comment); }
      for (const [text, action] of [['Go to', () => go(annotation.page)], ['Edit comment', () => editComment(annotation)], ['Delete', () => { void save({ type: 'delete', id: annotation.id }).catch(() => {}); }]]) {
        const button = document.createElement('button'); button.textContent = text; button.onclick = action; card.append(button);
      }
      $('notesList').append(card);
    }
  }
  function save(operation) {
    const epoch = generation;
    const next = saveQueue.then(async () => {
      if (epoch !== generation) throw new Error('Document reloaded. Try the edit again.');
      if (snapshot.error) throw new Error(snapshot.error);
      saveStatus('Saving annotations…');
      await rpc('annotate', { operation, fingerprint: snapshot.state?.document.sha256, revision: snapshot.revision });
      saveStatus(`Saved to ${snapshot.filename}`);
    }).catch(error => { saveStatus(`Not saved: ${error.message}`, true); throw error; });
    saveQueue = next.catch(() => {}); return next;
  }
  function newAnnotation(type, entry, rects, quote = '') { return { id: crypto.randomUUID(), type, page: entry.number, rects: rects.slice(0, 500), quote: quote.slice(0, 10000), comment: '', color: $('annotationColor').value }; }
  function editComment(annotation) {
    editing = structuredClone(annotation); $('commentInput').value = editing.comment; $('commentQuote').textContent = editing.quote;
    $('commentError').textContent = ''; $('commentDialog').showModal(); $('commentInput').focus();
  }
  $('mathSymbols').addEventListener('click', event => {
    const symbol = event.target.closest('[data-symbol]')?.dataset.symbol;
    if (!symbol) return;
    const input = $('commentInput');
    if (input.value.length - (input.selectionEnd - input.selectionStart) + symbol.length > input.maxLength) {
      $('commentError').textContent = 'The comment has reached its length limit.'; return;
    }
    input.setRangeText(symbol, input.selectionStart, input.selectionEnd, 'end'); input.focus();
  });
  $('commentCancel').onclick = () => $('commentDialog').close();
  $('commentForm').onsubmit = async event => {
    event.preventDefault(); if (!editing) return;
    $('commentSave').disabled = true; editing.comment = $('commentInput').value;
    try { await save({ type: 'put', annotation: editing }); $('commentDialog').close(); }
    catch (error) { $('commentError').textContent = error.message; }
    finally { $('commentSave').disabled = false; }
  };
  function selected(type) {
    const selection = getSelection(), range = selection?.rangeCount && !selection.isCollapsed ? selection.getRangeAt(0) : null;
    const groups = [];
    if (range) for (const entry of entries) {
      const zones = pageData(entry).zones, chosen = [...entry.textLayer.children].filter(span => range.intersectsNode(span)).map(span => zones[Number(span.dataset.zone)]);
      if (chosen.length) groups.push(newAnnotation(type, entry, chosen.map(({ x, y, width, height }) => ({ x, y, width, height })), chosen.map(z => z.text).join(' ')));
    }
    if (!groups.length) { $('annotationTool').value = type; toolChanged(); status(type === 'comment' ? 'Click a page to add a comment.' : `Drag on a page to ${type} an area.`); return; }
    selection.removeAllRanges();
    if (type === 'comment') editComment(groups[0]);
    else void (async () => { try { for (const annotation of groups) await save({ type: 'put', annotation }); } catch {} })();
  }
  function toolChanged() { $('pages').classList.toggle('drawing', $('annotationTool').value !== 'select'); }
  function point(event, entry) {
    const box = entry.surface.getBoundingClientRect(); let x = (event.clientX - box.left) / box.width, y = (event.clientY - box.top) / box.height;
    [x, y] = angle(entry) === 90 ? [y, 1 - x] : angle(entry) === 180 ? [1 - x, 1 - y] : angle(entry) === 270 ? [1 - y, x] : [x, y];
    return { x: Math.max(0, Math.min(1, x)), y: Math.max(0, Math.min(1, y)) };
  }
  function startDraw(event, entry) {
    const type = $('annotationTool').value; if (type === 'select' || event.button !== 0 || !ready || !entry.rendered) return;
    event.preventDefault(); const start = point(event, entry), preview = document.createElement('div'); preview.className = 'selectionPreview'; entry.surface.append(preview);
    entry.surface.setPointerCapture(event.pointerId);
    const rectangle = end => ({ x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), width: Math.abs(end.x - start.x), height: Math.abs(end.y - start.y) });
    const move = e => place(preview, rectangle(point(e, entry)));
    const clean = () => { preview.remove(); entry.surface.removeEventListener('pointermove', move); entry.surface.removeEventListener('pointerup', end); entry.surface.removeEventListener('pointercancel', clean); };
    const end = e => {
      const rect = rectangle(point(e, entry)); clean();
      if (type === 'comment' && rect.width * entry.width * entry.scale < 8 && rect.height * entry.height * entry.scale < 8) Object.assign(rect, { x: Math.min(start.x, .98), y: Math.min(start.y, .98), width: .02, height: .02 });
      if (rect.width < .001 || rect.height < .001) return;
      const words = pageData(entry).zones.filter(z => z.x + z.width / 2 >= rect.x && z.x + z.width / 2 <= rect.x + rect.width && z.y + z.height / 2 >= rect.y && z.y + z.height / 2 <= rect.y + rect.height);
      const rects = words.length && $('snapToText').checked && type !== 'comment' ? words.map(({ x, y, width, height }) => ({ x, y, width, height })) : [rect];
      const annotation = newAnnotation(type, entry, rects, words.map(z => z.text).join(' '));
      if (type === 'comment') editComment(annotation); else void save({ type: 'put', annotation }).catch(() => {});
    };
    entry.surface.addEventListener('pointermove', move); entry.surface.addEventListener('pointerup', end); entry.surface.addEventListener('pointercancel', clean);
  }
  function stopOcr() { ocrId++; vscode.postMessage({ type: 'cancelOcr' }); }
  async function recognize(entry, epoch, id) {
    checkSize(entry); const currentWorker = worker, signal = controller.signal;
    await textFor(entry, currentWorker, signal);
    if (epoch !== generation || id !== ocrId) return;
    const pixels = await task(currentWorker.doc.getPage(entry.number).getImageData(false).run(), signal);
    await task(currentWorker.doc.getPage(entry.number).reset().run(), signal);
    if (epoch !== generation || id !== ocrId) return;
    const raw = document.createElement('canvas'); raw.width = pixels.width; raw.height = pixels.height; raw.getContext('2d').putImageData(pixels, 0, 0);
    const output = document.createElement('canvas'), turns = angle(entry), swapped = turns % 180 !== 0;
    const scale = Math.min(1, Math.sqrt(12000000 / (raw.width * raw.height)));
    output.width = Math.max(1, Math.round((swapped ? raw.height : raw.width) * scale)); output.height = Math.max(1, Math.round((swapped ? raw.width : raw.height) * scale));
    const context = output.getContext('2d'); context.translate(output.width / 2, output.height / 2); context.rotate(turns * Math.PI / 180); context.scale(scale, scale); context.drawImage(raw, -raw.width / 2, -raw.height / 2);
    raw.width = raw.height = 0;
    const blob = await new Promise(resolve => output.toBlob(resolve, 'image/png')); output.width = output.height = 0;
    if (!blob) throw new Error('Could not prepare the page for OCR.');
    const png = await blob.arrayBuffer();
    if (epoch !== generation || id !== ocrId) return;
    $('ocrStatus').textContent = `Recognizing page ${entry.number} of ${total}…`;
    const response = await rpc('ocr', { page: entry.number, png, rotation: turns, languages: languages(), fingerprint: snapshot.state?.document.sha256 });
    if (epoch !== generation || id !== ocrId) return;
    if (response.error) { temporaryOcr[entry.number] = response.result; saveStatus(response.error, true); }
    else delete temporaryOcr[entry.number];
    drawText(entry); updateText();
    $('ocrStatus').textContent = response.error || `Page ${entry.number}: OCR complete${response.result.text.trim() ? '.' : '; no text recognized.'}`;
    if (response.error) throw new Error(response.error);
  }
  async function runOcr(all = false, automatic = false) {
    if (!ready || ocrBusy) return;
    if (!languages().length) { $('ocrStatus').textContent = 'Select at least one OCR language.'; return; }
    ocrBusy = true; controls(); const epoch = generation, id = ++ocrId, target = page;
    try {
      for (const entry of all ? entries : [entries[target - 1]]) {
        if (epoch !== generation || id !== ocrId) break;
        if (all || automatic) { await textFor(entry); if (entry.text.trim() || cached(entry)) continue; }
        await recognize(entry, epoch, id);
      }
      if (all && epoch === generation && id === ocrId) $('ocrStatus').textContent = 'OCR of missing pages complete.';
    } catch (error) { if (epoch === generation) $('ocrStatus').textContent = error.message; }
    finally { if (epoch === generation) { ocrBusy = false; controls(); if (page !== target) maybeAutoOcr(entries[page - 1]); } }
  }
  function maybeAutoOcr(entry) { if (entry && entry.text !== undefined && !entry.text.trim() && !cached(entry) && $('autoOcr').checked && !ocrBusy) void runOcr(false, true); }
  async function load() {
    const epoch = ++generation; stopSearch(); stopOcr(); controller?.abort(); worker?.terminate();
    for (const pending of requests.values()) { clearTimeout(pending.timer); pending.reject(new Error('Document reloaded.')); } requests.clear();
    controller = new AbortController(); const signal = controller.signal;
    ready = false; total = 0; entries = []; rendering = false; ocrBusy = false; temporaryOcr = {}; snapshot = {};
    $('pages').replaceChildren(); $('reader').hidden = true; $('welcome').hidden = false; $('welcome').textContent = 'Opening document…';
    $('results').replaceChildren(); $('searchStatus').textContent = ''; $('pageText').textContent = ''; outline([]); controls(); status('Loading…');
    try {
      const buffer = await task(new Promise((resolve, reject) => { pendingDocument = { resolve, reject }; vscode.postMessage({ type: 'load', requestId: epoch }); }), signal);
      if (epoch !== generation) return;
      if (buffer.byteLength > Number(document.body.dataset.maxBytes)) throw new Error('The document exceeds the configured size limit.');
      if (new TextDecoder().decode(new Uint8Array(buffer, 0, Math.min(8, buffer.byteLength))) !== 'AT&TFORM') throw new Error('This is not a valid DjVu file.');
      worker = new DjVu.Worker();
      worker.worker.addEventListener('error', () => { if (epoch === generation) { controller.abort(); fail(new Error('The DjVu decoder stopped unexpectedly.')); } });
      await task(worker.createDocument(buffer), signal);
      const [bundled, count, contents] = await task(worker.run(worker.doc.isBundled(), worker.doc.getPagesQuantity(), worker.doc.getContents()), signal);
      if (epoch !== generation) return;
      if (!bundled) throw new Error('Multi-file (indirect) DjVu documents are not supported yet. Bundle the document into a single .djvu file first.');
      if (!Number.isInteger(count) || count < 1 || count > 10000) throw new Error('The document has no pages or exceeds the 10,000-page limit.');
      const sizes = await task(worker.doc.getPagesSizes().run(), signal);
      // INFO orientation is cheap to inspect and needed before laying out page placeholders.
      const rotations = await task(worker.run(...sizes.map((_, i) => worker.doc.getPage(i + 1).init().getRotation())), signal);
      if (epoch !== generation) return;
      total = count; entries = sizes.map((size, index) => makeEntry({ ...size, rotation: rotations[index] }, index));
      page = Math.max(1, Math.min(total, page)); ready = true; $('welcome').hidden = true;
      outline(contents); layout(false); go(page); notes();
    } catch (error) { if (epoch === generation) fail(error); }
  }
  function changeZoom(factor) {
    const entry = entries[page - 1]; if (!entry) return;
    zoom = String(Math.round(Math.max(.1, Math.min(4, entry.scale * entry.dpi / 96 * factor)) * 100) / 100); layout(); persist();
  }
  function readingStyle() {
    const size = Math.max(14, Math.min(40, Number($('readerSize').value) || 20));
    $('reader').style.setProperty('--reading-font', $('readerFont').value); $('reader').style.setProperty('--reading-size', `${size}px`); persist();
  }
  $('prev').onclick = () => go(page - 1); $('next').onclick = () => go(page + 1); $('page').onchange = () => go(Number($('page').value));
  $('zoom').onchange = () => { zoom = $('zoom').value; layout(); persist(); }; $('zoomIn').onclick = () => changeZoom(1.25); $('zoomOut').onclick = () => changeZoom(.8);
  $('rotate').onclick = () => { rotation = (rotation + 90) % 360; layout(); persist(); };
  $('viewMode').onchange = () => { mode = $('viewMode').value; go(page); };
  $('viewOriginal').onclick = () => { mode = 'continuous'; go(page); };
  $('openReader').onclick = () => { mode = 'text'; go(page); };
  for (const name of ['text', 'outline', 'notes']) $(name + 'Toggle').onclick = () => toggle(name + 'Panel', name + 'Toggle');
  $('reload').onclick = () => void load(); $('searchForm').onsubmit = search;
  $('cancelSearch').onclick = () => { stopSearch(); $('searchStatus').textContent = 'Search stopped.'; };
  $('annotationTool').onchange = toolChanged;
  $('snapToText').onchange = persist;
  for (const type of ['highlight', 'underline', 'comment']) { $(type + 'Selection').onmousedown = event => event.preventDefault(); $(type + 'Selection').onclick = () => selected(type); }
  $('contrast').oninput = () => { layout(); persist(); }; $('resetClarity').onclick = () => { $('contrast').value = 100; layout(); persist(); };
  $('actualPixels').onclick = () => { zoom = 'pixels'; layout(); persist(); };
  $('readerFont').onchange = $('readerSize').onchange = readingStyle;
  $('languages').onchange = persist; $('autoOcr').onchange = () => { persist(); maybeAutoOcr(entries[page - 1]); };
  $('ocrPage').onclick = () => void runOcr(); $('ocrAll').onclick = () => void runOcr(true); $('ocrCancel').onclick = () => { stopOcr(); $('ocrStatus').textContent = 'Stopping OCR…'; };
  document.addEventListener('keydown', event => {
    if ($('commentDialog').open) return;
    if (event.ctrlKey || event.metaKey) { if (event.key.toLowerCase() === 'f') { event.preventDefault(); if ($('textPanel').hidden) toggle('textPanel', 'textToggle'); $('query').focus(); } return; }
    if (/INPUT|TEXTAREA|SELECT|BUTTON/.test(event.target.tagName) || event.altKey) return;
    const actions = { ArrowLeft: () => go(page - 1), PageUp: () => go(page - 1), ArrowRight: () => go(page + 1), PageDown: () => go(page + 1), Home: () => go(1), End: () => go(total), '+': () => changeZoom(1.25), '=': () => changeZoom(1.25), '-': () => changeZoom(.8), '0': () => { zoom = 'page'; layout(); persist(); }, r: () => $('rotate').click(), t: () => $('textToggle').click() };
    if (actions[event.key]) { event.preventDefault(); actions[event.key](); }
  });
  new ResizeObserver(() => layout()).observe(viewport);
  window.addEventListener('pagehide', () => { generation++; stopSearch(); stopOcr(); controller?.abort(); worker?.terminate(); });
  if (!['page', 'width', 'pixels'].includes(zoom) && !(Number(zoom) >= .1 && Number(zoom) <= 4)) zoom = 'page';
  for (const name of ['text', 'outline', 'notes']) if (saved[name + 'Open']) { $(name + 'Panel').hidden = false; $(name + 'Toggle').setAttribute('aria-expanded', 'true'); }
  if (Array.isArray(saved.languages)) for (const input of $('languages').querySelectorAll('input')) input.checked = saved.languages.includes(input.value);
  $('snapToText').checked = saved.snapToText !== false;
  $('autoOcr').checked = saved.autoOcr === true; $('contrast').value = saved.contrast || 100;
  if (['serif', 'sans-serif', 'monospace'].includes(saved.readerFont)) $('readerFont').value = saved.readerFont;
  $('readerSize').value = saved.readerSize || 20; readingStyle(); void load();
})();
