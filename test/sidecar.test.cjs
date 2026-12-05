const { test } = require('node:test');
const assert = require('node:assert/strict');
const { SidecarStore } = require('../src/sidecar');
const uri = path => ({ path, with: update => uri(update.path) });
const notFound = () => Object.assign(new Error('missing'), { code: 'FileNotFound' });
function fixture() {
  const files = new Map(), writes = [];
  const fs = {
    stat: async u => { if (!files.has(u.path)) throw notFound(); return { size: files.get(u.path).length }; },
    readFile: async u => { if (!files.has(u.path)) throw notFound(); return files.get(u.path); },
    writeFile: async (u, data) => { writes.push(u.path); files.set(u.path, Buffer.from(data)); },
    rename: async (a, b) => { if (!files.has(a.path)) throw notFound(); files.set(b.path, files.get(a.path)); files.delete(a.path); },
    delete: async u => files.delete(u.path),
  };
  const store = new SidecarStore(uri('/books/book.DJVU'), fs);
  return { store, files, fs, writes };
}
const item = { id: 'one', type: 'highlight', page: 1, rects: [{ x: .1, y: .2, width: .3, height: .04 }], quote: 'Hello', comment: 'English français العربية русский Deutsch ∫₀¹ x² dx = ⅓; ∑ α ≤ ∞; \\frac{1}{3}', color: 'yellow' };
const put = (store, annotation = item, revision = store.revision) => store.apply({ type: 'put', annotation }, store.identity.sha256, revision);
test('writes an atomic same-stem sidecar, preserving multilingual comments across reopen', async () => {
  const { store, files, fs, writes } = fixture(); await store.load(Buffer.from('document'));
  await put(store); assert.equal(store.sidecarUri.path, '/books/book.annotations.json');
  assert.ok(writes.every(path => path.endsWith('.tmp'))); assert.equal(files.size, 1);
  const reopened = new SidecarStore(uri('/books/book.DJVU'), fs); await reopened.load(Buffer.from('document'));
  assert.deepEqual(reopened.state.annotations, [item]);
  await reopened.apply({ type: 'delete', id: 'one' }, reopened.identity.sha256, reopened.revision);
  assert.deepEqual(JSON.parse(files.get(store.sidecarUri.path)).annotations, []);
});
test('rejects stale editor revisions, preserves concurrent OCR and marks', async () => {
  const { store } = fixture(); await store.load(Buffer.from('document')); const revision = store.revision;
  await Promise.all([put(store), store.saveOcr(2, { text: 'words', language: 'eng+ara', zones: [] }, store.identity.sha256)]);
  assert.equal(store.state.annotations.length, 1); assert.equal(store.state.ocr[2].text, 'words');
  await assert.rejects(put(store, { ...item, id: 'two' }, revision), /another editor/);
});
test('never overwrites corrupt, mismatched, or externally edited sidecars', async () => {
  for (const bad of ['not JSON', JSON.stringify({ schemaVersion: 2 }), JSON.stringify({ schemaVersion: 1, document: { sha256: 'wrong' } })]) {
    const { store, files } = fixture(); files.set(store.sidecarUri.path, Buffer.from(bad));
    await store.load(Buffer.from('document')); await assert.rejects(put(store), /Cannot load/);
    assert.equal(files.get(store.sidecarUri.path).toString(), bad);
  }
  const { store, files } = fixture(); await store.load(Buffer.from('document')); await put(store);
  files.set(store.sidecarUri.path, Buffer.from('external edit'));
  await assert.rejects(put(store, { ...item, comment: 'changed' }), /changed outside/);
  assert.equal(files.get(store.sidecarUri.path).toString(), 'external edit'); assert.deepEqual(store.state.annotations, [item]);
});
test('failed replacement keeps prior contents and removes temporary file', async () => {
  const { store, files, fs } = fixture(); await store.load(Buffer.from('document')); await put(store);
  const prior = files.get(store.sidecarUri.path); fs.rename = async () => { throw new Error('Permission denied'); };
  await assert.rejects(put(store, { ...item, comment: 'unsaved' }), /Permission denied/);
  assert.deepEqual(files.get(store.sidecarUri.path), prior); assert.equal(files.size, 1); assert.deepEqual(store.state.annotations, [item]);
});
test('rejects invalid coordinates and changed document fingerprints', async () => {
  const { store } = fixture(); await store.load(Buffer.from('document'));
  await assert.rejects(put(store, { ...item, rects: [{ x: .9, y: 0, width: .5, height: .1 }] }), /coordinates/);
  await assert.rejects(store.apply({ type: 'put', annotation: item }, 'other-document', store.revision), /document changed/);
});
