'use strict';
const { createHash, randomUUID } = require('node:crypto');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const MAX_BYTES = 32 * 1024 * 1024;
const MAX_ITEMS = 20000;
function rect(value) {
  if (!value || !['x', 'y', 'width', 'height'].every(k => Number.isFinite(value[k])) ||
      value.x < 0 || value.y < 0 || value.width <= 0 || value.height <= 0 ||
      value.x + value.width > 1.00001 || value.y + value.height > 1.00001) throw new Error('Invalid annotation coordinates.');
  return Object.fromEntries(['x', 'y', 'width', 'height'].map(k => [k, value[k]]));
}
function annotation(value) {
  if (!value || typeof value.id !== 'string' || !/^[\w-]{1,80}$/.test(value.id) ||
      !['highlight', 'underline', 'comment'].includes(value.type) ||
      !Number.isInteger(value.page) || value.page < 1 || value.page > 100000 ||
      !Array.isArray(value.rects) || !value.rects.length || value.rects.length > 500 ||
      typeof value.comment !== 'string' || value.comment.length > 10000 ||
      typeof value.quote !== 'string' || value.quote.length > 10000) throw new Error('Invalid annotation data.');
  return { id: value.id, type: value.type, page: value.page, rects: value.rects.map(rect),
    comment: value.comment, quote: value.quote, color: ['yellow', 'green', 'pink', 'blue'].includes(value.color) ? value.color : 'yellow' };
}
function ocrPage(value) {
  if (!value || typeof value.text !== 'string' || value.text.length > 1000000 ||
      typeof value.language !== 'string' || !/^(eng|fra|ara|rus|deu)(\+(eng|fra|ara|rus|deu))*$/.test(value.language) ||
      !Array.isArray(value.zones) || value.zones.length > 30000) throw new Error('Invalid OCR data.');
  return { text: value.text, language: value.language, zones: value.zones.map(zone => {
    if (typeof zone.text !== 'string' || zone.text.length > 10000) throw new Error('Invalid OCR text zone.');
    return { ...rect(zone), text: zone.text };
  }) };
}
function validate(value, identity) {
  if (!value || value.schemaVersion !== 1 || value.document?.sha256 !== identity.sha256 ||
      value.document?.name !== identity.name) throw new Error('The annotation file belongs to a different document or uses an unsupported format. It has not been overwritten.');
  if (!Array.isArray(value.annotations) || value.annotations.length > MAX_ITEMS || !value.ocr || typeof value.ocr !== 'object' || Array.isArray(value.ocr)) throw new Error('Invalid annotation file. It has not been overwritten.');
  const annotations = value.annotations.map(annotation);
  if (new Set(annotations.map(a => a.id)).size !== annotations.length) throw new Error('Duplicate annotation IDs.');
  const ocr = {};
  for (const [page, data] of Object.entries(value.ocr)) {
    if (!/^[1-9]\d{0,4}$/.test(page)) throw new Error('Invalid OCR page number.');
    ocr[page] = ocrPage(data);
  }
  return { schemaVersion: 1, document: identity, annotations, ocr };
}
class SidecarStore {
  constructor(uri, fs) {
    this.uri = uri; this.fs = fs;
    this.sidecarUri = uri.with({ path: uri.path.replace(/\.(djvu|djv)$/i, '') + '.annotations.json' });
    this.queue = Promise.resolve(); this.revision = 0; this.state = null;
  }
  enqueue(fn) { const next = this.queue.then(fn); this.queue = next.catch(() => {}); return next; }
  async readDisk() {
    try {
      const stat = await this.fs.stat(this.sidecarUri);
      if (stat.size > MAX_BYTES) throw new Error('Annotation file exceeds 32 MiB.');
      const bytes = await this.fs.readFile(this.sidecarUri);
      if (bytes.byteLength > MAX_BYTES) throw new Error('Annotation file exceeds 32 MiB.');
      return bytes;
    } catch (error) { if (error.code === 'FileNotFound' || error.code === 'ENOENT') return null; throw error; }
  }
  load(bytes) { return this.enqueue(async () => {
    this.identity = { name: this.uri.path.split('/').pop(), sha256: hash(bytes) };
    this.error = null;
    try {
      const disk = await this.readDisk(); this.diskHash = disk ? hash(disk) : null;
      this.state = disk ? validate(JSON.parse(Buffer.from(disk).toString('utf8')), this.identity) :
        { schemaVersion: 1, document: this.identity, annotations: [], ocr: {} };
    } catch (error) {
      this.error = `Cannot load annotations: ${error.message}`;
      this.state = { schemaVersion: 1, document: this.identity, annotations: [], ocr: {} };
    }
    this.revision++;
    return this.snapshot();
  }); }
  snapshot() { return { state: this.state, revision: this.revision, error: this.error, filename: this.sidecarUri.path.split('/').pop() }; }
  async commit(next) {
    if (this.error) throw new Error(this.error);
    const bytes = Buffer.from(JSON.stringify(next, null, 2) + '\n');
    if (bytes.length > MAX_BYTES) throw new Error('Annotation file would exceed 32 MiB.');
    const current = await this.readDisk();
    if ((current ? hash(current) : null) !== this.diskHash) throw new Error('The annotation file changed outside this viewer. Reload the document before saving; your file has not been overwritten.');
    const temporary = this.sidecarUri.with({ path: this.sidecarUri.path + '.' + randomUUID() + '.tmp' });
    try {
      await this.fs.writeFile(temporary, bytes);
      // Recheck immediately before replacing so external edits made during write are detected.
      const latest = await this.readDisk();
      if ((latest ? hash(latest) : null) !== this.diskHash) throw new Error('The annotation file changed outside this viewer. Reload before saving.');
      await this.fs.rename(temporary, this.sidecarUri, { overwrite: true });
    } finally { try { await this.fs.delete(temporary); } catch {} }
    this.state = next; this.diskHash = hash(bytes); this.revision++;
    return this.snapshot();
  }
  apply(operation, fingerprint, revision) { return this.enqueue(async () => {
    if (!this.state || fingerprint !== this.identity.sha256) throw new Error('The document changed. Reload before annotating.');
    if (revision !== this.revision) throw new Error('Annotations changed in another editor. Try the edit again.');
    const next = structuredClone(this.state);
    if (operation?.type === 'put') {
      const item = annotation(operation.annotation), index = next.annotations.findIndex(a => a.id === item.id);
      if (index >= 0) next.annotations[index] = item;
      else { if (next.annotations.length >= MAX_ITEMS) throw new Error('Too many annotations.'); next.annotations.push(item); }
    } else if (operation?.type === 'delete' && typeof operation.id === 'string') {
      next.annotations = next.annotations.filter(a => a.id !== operation.id);
    } else throw new Error('Unknown annotation operation.');
    return this.commit(next);
  }); }
  saveOcr(page, result, fingerprint) { return this.enqueue(async () => {
    if (!this.state || fingerprint !== this.identity.sha256) throw new Error('The document changed during OCR.');
    if (!Number.isInteger(page) || page < 1 || page > 99999) throw new Error('Invalid page number.');
    const next = structuredClone(this.state); next.ocr[page] = ocrPage(result);
    return this.commit(next);
  }); }
}
module.exports = { SidecarStore, annotation, validate, rect, ocrPage };
