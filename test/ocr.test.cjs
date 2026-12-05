const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { OcrService, imageSize, unrotate } = require('../src/ocr');
const root = path.resolve(__dirname, '..');
test('offline WASM OCR loads all five languages and produces text with bounded word boxes', { timeout: 180000 }, async () => {
  const service = new OcrService(root);
  try {
    const result = await service.recognize(fs.readFileSync(path.join(__dirname, 'fixtures/ocr-languages.png')), ['eng', 'fra', 'ara', 'rus', 'deu'], 'test', () => {});
    assert.match(result.text, /Reader/); assert.match(result.text, /Bonjour/); assert.match(result.text, /Deutsch/);
    assert.match(result.text, /книга/); assert.match(result.text, /كتاب/);
    assert.equal(result.language, 'ara+deu+eng+fra+rus'); assert.ok(result.zones.length > 15);
    for (const z of result.zones) { assert.ok(z.x >= 0 && z.y >= 0 && z.x + z.width <= 1 && z.y + z.height <= 1); }
  } finally { await service.cancel(); }
});
test('rejects unsupported languages, invalid image inputs, and excessive pixel counts', async () => {
  const service = new OcrService(root);
  await assert.rejects(service.recognize(Buffer.alloc(0), ['xxx'], null, () => {}), /languages/);
  assert.throws(() => imageSize(Buffer.from('bad image')), /PNG/);
  const bytes = fs.readFileSync(path.join(__dirname, 'fixtures/ocr-languages.png')); bytes.writeUInt32BE(100000, 16);
  assert.throws(() => imageSize(bytes), /megapixel/);
});
test('maps OCR rectangles back from each rotated image to source coordinates', () => {
  const result = { text: 'x', language: 'eng', zones: [{ text: 'x', x: .1, y: .2, width: .3, height: .4 }] };
  for (const angle of [0, 90, 180, 270]) {
    const recovered = unrotate(unrotate(result, angle), (360 - angle) % 360).zones[0];
    for (const key of ['x', 'y', 'width', 'height']) assert.ok(Math.abs(recovered[key] - result.zones[0][key]) < 1e-10);
  }
});
test('cancellation rejects the active job and allows a later recognition', { timeout: 180000 }, async () => {
  const service = new OcrService(root), bytes = fs.readFileSync(path.join(__dirname, 'fixtures/ocr-languages.png'));
  try {
    const recognition = service.recognize(bytes, ['eng'], 'owner', () => {});
    const rejection = assert.rejects(recognition, /cancelled/); await service.cancel('owner'); await rejection;
    const result = await service.recognize(bytes, ['eng'], 'owner', () => {}); assert.match(result.text, /Reader/);
  } finally { await service.cancel(); }
});
