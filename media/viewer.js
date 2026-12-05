/* global DjVu, acquireVsCodeApi */
'use strict';
(() => {
  const vscode = acquireVsCodeApi();
  const $ = id => document.getElementById(id);
  const saved = vscode.getState() || {};
  let page = Number.isInteger(saved.page) && saved.page > 0 ? saved.page : 1;
  let zoom = ['page', 'width'].includes(saved.zoom) || (Number(saved.zoom) >= 0.1 && Number(saved.zoom) <= 4) ? String(saved.zoom) : 'page';
  let rotation = [0, 90, 180, 270].includes(saved.rotation) ? saved.rotation : 0;
  let worker, controller, total = 0, generation = 0, searchId = 0, rendering = false, ready = false;
  let renderedPage = 0, dpi = 300, scale = 1;
  let pendingDocument;
  const canvas = $('canvas'), viewport = $('viewport'), paper = $('paper');
  window.addEventListener('message', event => {
    const message = event.data;
    if (message?.type !== 'document' || message.requestId !== generation || !pendingDocument) return;
    const { resolve, reject } = pendingDocument; pendingDocument = undefined;
    if (message.error) reject(new Error(message.error));
    else if (message.bytes instanceof ArrayBuffer) resolve(message.bytes);
    else reject(new Error('The document could not be transferred to the viewer.'));
  });

  function persist() { vscode.setState({ page, zoom, rotation, textOpen: !$('textPanel').hidden, outlineOpen: !$('outlinePanel').hidden }); }
  function status(message, error = false) { $('status').textContent = message; $('status').classList.toggle('error', error); }
  function fail(error) {
    ready = false;
    worker?.terminate();
    paper.style.display = 'none';
    $('welcome').hidden = false;
    $('welcome').textContent = `Cannot display this document.\n${error?.message || String(error)}\nUse Reload to try again.`;
    status('Unable to display document', true);
    controls();
  }
  // Reject hung decoder tasks as well as fetches on reload/close.
  function task(promise, signal = controller.signal) {
    return new Promise((resolve, reject) => {
      const abort = () => finish(reject, new Error('Operation cancelled.'));
      const timer = setTimeout(() => finish(reject, new Error('Decoding took too long. The document may be damaged or too complex.')), 60000);
      const finish = (fn, value) => { clearTimeout(timer); signal.removeEventListener('abort', abort); fn(value); };
      signal.addEventListener('abort', abort, { once: true });
      promise.then(value => finish(resolve, value), error => finish(reject, error));
      if (signal.aborted) abort();
    });
  }
  function controls() {
    $('prev').disabled = !ready || page <= 1;
    $('next').disabled = !ready || page >= total;
    $('page').disabled = !ready;
    $('page').value = page;
    $('page').max = total || 1;
    $('pageCount').textContent = `/ ${total || '—'}`;
    $('searchButton').disabled = !ready;
  }
  function zoomOption() {
    $('zoom').querySelector('[data-custom]')?.remove();
    if (![...$('zoom').options].some(o => o.value === zoom)) {
      const option = new Option(`${Math.round(Number(zoom) * 100)}%`, zoom);
      option.dataset.custom = 'true'; $('zoom').add(option);
    }
    $('zoom').value = zoom;
  }
  function layout() {
    zoomOption();
    if (!renderedPage) return;
    const swapped = rotation % 180 !== 0;
    const w = swapped ? canvas.height : canvas.width, h = swapped ? canvas.width : canvas.height;
    const availableWidth = Math.max(50, viewport.clientWidth - 48);
    const availableHeight = Math.max(50, viewport.clientHeight - 48);
    scale = zoom === 'width' ? availableWidth / w : zoom === 'page' ? Math.min(availableWidth / w, availableHeight / h) : Number(zoom) * 96 / dpi;
    paper.style.width = `${w * scale}px`; paper.style.height = `${h * scale}px`;
    canvas.style.width = `${canvas.width * scale}px`; canvas.style.height = `${canvas.height * scale}px`;
    canvas.style.left = `${(w - canvas.width) * scale / 2}px`; canvas.style.top = `${(h - canvas.height) * scale / 2}px`;
    canvas.style.transform = `rotate(${rotation}deg)`;
  }
  async function render() {
    if (rendering || !ready) return;
    const epoch = generation, currentWorker = worker, signal = controller.signal;
    rendering = true;
    try {
      while (ready && epoch === generation && renderedPage !== page) {
        const target = page;
        status(`Rendering page ${target}…`);
        const [width, height, resolution] = await task(currentWorker.run(
          currentWorker.doc.getPage(target).getWidth(), currentWorker.doc.getPage(target).getHeight(), currentWorker.doc.getPage(target).getDpi(),
        ), signal);
        if (epoch !== generation) return;
        if (!Number.isFinite(width * height) || width <= 0 || height <= 0 || width * height > 40000000) {
          throw new Error('This page exceeds the 40-megapixel rendering limit.');
        }
        const [pixels, text] = await task(currentWorker.run(
          currentWorker.doc.getPage(target).getImageData(), currentWorker.doc.getPage(target).getText(),
        ), signal);
        if (epoch !== generation) return;
        if (target !== page) continue;
        canvas.width = pixels.width; canvas.height = pixels.height;
        canvas.getContext('2d').putImageData(pixels, 0, 0);
        canvas.setAttribute('aria-label', `Page ${target} of ${total}`);
        dpi = resolution > 0 ? resolution : 300;
        renderedPage = target;
        $('pageText').textContent = text || 'No OCR text on this page. This viewer reads embedded text; it does not perform OCR.';
        $('textHeading').textContent = `Page ${target} text`;
        $('welcome').hidden = true; paper.style.display = 'block';
        layout(); viewport.scrollTo(0, 0);
        status(`Page ${target} of ${total} · ${pixels.width} × ${pixels.height}`);
        persist();
      }
    } catch (error) { if (epoch === generation) fail(error); }
    finally { if (epoch === generation) rendering = false; }
  }
  function go(number) {
    if (!ready || !Number.isFinite(number)) { controls(); return; }
    page = Math.max(1, Math.min(total, Math.trunc(number)));
    controls(); persist(); void render();
  }
  function toggle(panel, button) {
    $(panel).hidden = !$(panel).hidden;
    $(button).setAttribute('aria-expanded', String(!$(panel).hidden));
    persist(); layout();
  }
  function outline(items) {
    $('outline').replaceChildren();
    let count = 0;
    function list(entries, depth = 0) {
      const ul = document.createElement('ul');
      for (const entry of entries || []) {
        if (++count > 5000 || depth > 20) break;
        const li = document.createElement('li'), button = document.createElement('button');
        button.textContent = String(entry.description || 'Untitled bookmark');
        // Document links are never opened as websites, files, or commands.
        button.disabled = typeof entry.url !== 'string' || !entry.url.startsWith('#');
        button.addEventListener('click', async () => {
          const epoch = generation;
          try {
            const number = await task(worker.doc.getPageNumberByUrl(entry.url).run());
            if (epoch === generation && number) go(number);
          } catch (error) { if (epoch === generation) status(error.message, true); }
        });
        li.append(button);
        if (Array.isArray(entry.children)) li.append(list(entry.children, depth + 1));
        ul.append(li);
      }
      return ul;
    }
    if (Array.isArray(items) && items.length) $('outline').append(list(items));
    else $('outline').textContent = 'No bookmarks in this document.';
  }
  function stopSearch() { searchId++; $('cancelSearch').hidden = true; }
  async function search(event) {
    event.preventDefault();
    stopSearch();
    const query = $('query').value.trim().toLocaleLowerCase();
    $('results').replaceChildren(); $('searchStatus').textContent = '';
    if (!ready || !query) return;
    const id = searchId, epoch = generation, currentWorker = worker, signal = controller.signal;
    let matches = 0;
    $('cancelSearch').hidden = false;
    try {
      for (let number = 1; number <= total; number++) {
        if (id !== searchId || epoch !== generation) return;
        $('searchStatus').textContent = `Searching page ${number} of ${total}…`;
        const text = await task(currentWorker.doc.getPage(number).getText().run(), signal);
        if (id !== searchId || epoch !== generation) return;
        const index = text.toLocaleLowerCase().indexOf(query);
        if (index !== -1) {
          matches++;
          const button = document.createElement('button');
          button.textContent = `Page ${number} — ${text.slice(Math.max(0, index - 35), index + query.length + 75).replace(/\s+/g, ' ')}`;
          button.addEventListener('click', () => go(number));
          $('results').append(button);
        }
        if (matches >= 200) break;
      }
      $('searchStatus').textContent = matches ? `${matches}${matches === 200 ? '+' : ''} matching pages` : 'No matches in embedded OCR text.';
    } catch (error) { if (id === searchId && epoch === generation) $('searchStatus').textContent = error.message || String(error); }
    finally { if (id === searchId && epoch === generation) $('cancelSearch').hidden = true; }
  }
  async function load() {
    const epoch = ++generation;
    stopSearch(); controller?.abort(); worker?.terminate();
    controller = new AbortController();
    const signal = controller.signal;
    ready = false; total = 0; renderedPage = 0; rendering = false;
    canvas.width = canvas.height = 0;
    paper.style.display = 'none'; $('welcome').hidden = false; $('welcome').textContent = 'Opening document…';
    $('results').replaceChildren(); $('searchStatus').textContent = ''; $('pageText').textContent = '';
    outline([]); controls(); status('Loading…');
    try {
      const maxBytes = Number(document.body.dataset.maxBytes);
      const buffer = await task(new Promise((resolve, reject) => {
        pendingDocument = { resolve, reject };
        vscode.postMessage({ type: 'load', requestId: epoch });
      }), signal);
      if (epoch !== generation) return;
      if (buffer.byteLength > maxBytes) throw new Error('The document exceeds the configured size limit.');
      if (new TextDecoder().decode(new Uint8Array(buffer, 0, Math.min(8, buffer.byteLength))) !== 'AT&TFORM') throw new Error('This is not a valid DjVu file.');
      worker = new DjVu.Worker();
      worker.worker.addEventListener('error', () => { if (epoch === generation) { controller.abort(); fail(new Error('The DjVu decoder stopped unexpectedly.')); } });
      await task(worker.createDocument(buffer), signal);
      if (epoch !== generation) return;
      const [bundled, pages, contents] = await task(worker.run(worker.doc.isBundled(), worker.doc.getPagesQuantity(), worker.doc.getContents()), signal);
      if (epoch !== generation) return;
      if (!bundled) throw new Error('Multi-file (indirect) DjVu documents are not supported yet. Bundle the document into a single .djvu file first.');
      if (!Number.isInteger(pages) || pages < 1) throw new Error('The document contains no readable pages.');
      total = pages; page = Math.max(1, Math.min(total, page)); ready = true;
      outline(contents); controls(); await render();
    } catch (error) { if (epoch === generation) fail(error); }
  }
  function changeZoom(factor) {
    const current = ['width', 'page'].includes(zoom) ? scale * dpi / 96 : Number(zoom);
    zoom = String(Math.round(Math.max(0.1, Math.min(4, current * factor)) * 100) / 100);
    layout(); persist();
  }
  $('prev').onclick = () => go(page - 1); $('next').onclick = () => go(page + 1);
  $('page').onchange = () => go(Number($('page').value));
  $('zoom').onchange = () => { zoom = $('zoom').value; layout(); persist(); };
  $('zoomIn').onclick = () => changeZoom(1.25); $('zoomOut').onclick = () => changeZoom(0.8);
  $('rotate').onclick = () => { rotation = (rotation + 90) % 360; layout(); persist(); };
  $('textToggle').onclick = () => toggle('textPanel', 'textToggle');
  $('outlineToggle').onclick = () => toggle('outlinePanel', 'outlineToggle');
  $('reload').onclick = () => void load(); $('searchForm').onsubmit = search;
  $('cancelSearch').onclick = () => { stopSearch(); $('searchStatus').textContent = 'Search stopped.'; };
  document.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey) {
      if (event.key.toLowerCase() === 'f') {
        event.preventDefault(); if ($('textPanel').hidden) toggle('textPanel', 'textToggle'); $('query').focus();
      }
      return;
    }
    if (/INPUT|TEXTAREA|SELECT|BUTTON/.test(event.target.tagName) || event.altKey) return;
    const actions = { ArrowLeft: () => go(page - 1), PageUp: () => go(page - 1), ArrowRight: () => go(page + 1), PageDown: () => go(page + 1), Home: () => go(1), End: () => go(total), '+': () => changeZoom(1.25), '=': () => changeZoom(1.25), '-': () => changeZoom(0.8), '0': () => { zoom = 'page'; layout(); persist(); }, r: () => $('rotate').click(), t: () => $('textToggle').click() };
    if (actions[event.key]) { event.preventDefault(); actions[event.key](); }
  });
  new ResizeObserver(layout).observe(viewport);
  window.addEventListener('pagehide', () => { generation++; stopSearch(); controller?.abort(); worker?.terminate(); });
  if (saved.textOpen) toggle('textPanel', 'textToggle');
  if (saved.outlineOpen) toggle('outlinePanel', 'outlineToggle');
  zoomOption(); void load();
})();
