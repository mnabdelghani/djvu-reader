'use strict';
const path = require('node:path');
const LANGUAGES = new Set(['eng', 'fra', 'ara', 'rus', 'deu']);
function imageSize(bytes) {
  if (!Buffer.isBuffer(bytes)) bytes = Buffer.from(bytes);
  if (bytes.length < 24 || bytes.length > 32 * 1024 * 1024 || bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new Error('OCR expects a PNG page image.');
  const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20);
  if (!width || !height || width * height > 16000000) throw new Error('OCR page image exceeds the 16-megapixel limit.');
  return { width, height };
}
class OcrService {
  constructor(root) { this.root = root; this.worker = null; this.language = ''; this.active = null; this.generation = 0; }
  async cancel(owner) {
    if (owner && this.active?.owner !== owner) return;
    this.generation++; this.engineToken = null; this.rejectCancelled?.(new Error('OCR cancelled.'));
    this.rejectCancelled = null;
    const worker = this.worker; this.worker = null; this.language = '';
    if (worker) await worker.terminate();
  }
  async recognize(bytes, languages, owner, progress) {
    if (this.active) throw new Error('OCR is already running for this document.');
    if (!Array.isArray(languages) || !languages.length || languages.length > 5 || languages.some(l => !LANGUAGES.has(l))) throw new Error('Choose supported OCR languages.');
    const { width, height } = imageSize(bytes);
    const language = [...new Set(languages)].sort().join('+');
    const epoch = this.generation;
    const job = { owner, progress }; this.active = job;
    let timeout;
    const cancelled = new Promise((_, reject) => { this.rejectCancelled = reject; });
    const work = async () => {
      if (!this.worker || this.language !== language) {
        if (this.worker) await this.worker.terminate();
        const { createWorker } = require(path.join(this.root, 'runtime', 'node_modules', 'tesseract.js'));
        if (epoch !== this.generation) throw new Error('OCR cancelled.');
        const engineToken = {}; this.engineToken = engineToken;
        const created = await createWorker(language, 1, {
          langPath: path.join(this.root, 'runtime', 'tessdata'), cacheMethod: 'none', gzip: true,
          logger: info => { if (this.engineToken === engineToken) this.active?.progress?.(info); },
          errorHandler: error => { if (this.engineToken === engineToken) this.rejectCancelled?.(new Error(String(error))); },
        });
        if (epoch !== this.generation) { await created.terminate(); throw new Error('OCR cancelled.'); }
        this.worker = created; this.language = language;
        await this.worker.setParameters({ tessedit_pageseg_mode: '3' });
      }
      const { data } = await this.worker.recognize(bytes, {}, { text: true, blocks: true });
      const zones = [];
      for (const block of data.blocks || []) for (const paragraph of block.paragraphs || []) for (const line of paragraph.lines || []) for (const word of line.words || []) {
        const b = word.bbox;
        if (!b || !word.text) continue;
        const x = Math.max(0, b.x0 / width), y = Math.max(0, b.y0 / height);
        const w = Math.min(1, b.x1 / width) - x, h = Math.min(1, b.y1 / height) - y;
        if (w > 0 && h > 0) zones.push({ x, y, width: w, height: h, text: word.text });
      }
      return { text: data.text || '', zones, language };
    };
    try {
      timeout = setTimeout(() => { void this.cancel(owner); }, 180000);
      return await Promise.race([work(), cancelled]);
    } finally { clearTimeout(timeout); if (this.active === job) { this.active = null; this.rejectCancelled = null; } }
  }
}
// Convert recognized boxes in the displayed orientation back to source-page coordinates.
function unrotate(result, rotation) {
  if (![0, 90, 180, 270].includes(rotation)) throw new Error('Invalid OCR orientation.');
  return { ...result, zones: result.zones.map(zone => {
    const { x, y, width: w, height: h } = zone;
    const box = rotation === 90 ? { x: y, y: 1 - x - w, width: h, height: w } :
      rotation === 180 ? { x: 1 - x - w, y: 1 - y - h, width: w, height: h } :
      rotation === 270 ? { x: 1 - y - h, y: x, width: h, height: w } : { x, y, width: w, height: h };
    return { ...zone, ...box, x: Math.max(0, box.x), y: Math.max(0, box.y) };
  }) };
}
module.exports = { OcrService, imageSize, LANGUAGES, unrotate };
