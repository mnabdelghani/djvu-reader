import { rollup } from 'rollup';
import commonjs from '@rollup/plugin-commonjs';
import { nodeResolve } from '@rollup/plugin-node-resolve';
import { copyFile, cp, mkdir, readFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';

// Keep upstream's wrapper: DjVu.Worker creates a self-contained blob worker from it.
const bundle = await rollup({
  input: 'third_party/djvujs/src/index.js',
  plugins: [nodeResolve({ browser: true }), commonjs()],
});
await bundle.write({
  file: 'media/djvu.js', format: 'iife', name: 'DjVu',
  intro: "function DjVuScript() {\n'use strict';",
  outro: '}\nreturn Object.assign(DjVuScript(), {DjVuScript});',
  banner: '/* DjVu.js, GPL-2.0-or-later. Corresponding source and notices: third_party/djvujs. */',
});
await bundle.close();
await copyFile('node_modules/pngjs/LICENSE', 'third_party/pngjs-LICENSE');
// vsce excludes root package-lock.json; preserve an explicit copy with the source.
await copyFile('package-lock.json', 'third_party/build-package-lock.json');

// Ship the pure JS/WASM OCR engine and language data. No native install or CDN is needed.
await rm('runtime', { recursive: true, force: true });
await mkdir('runtime/node_modules', { recursive: true });
await mkdir('runtime/tessdata', { recursive: true });
const require = createRequire(import.meta.url), copied = new Map();
async function copyPackage(name, from = require) {
  const manifest = from.resolve(name + '/package.json');
  const pkg = JSON.parse(await readFile(manifest, 'utf8'));
  if (copied.has(name)) {
    if (copied.get(name) !== pkg.version) throw new Error('Conflicting OCR dependency versions: ' + name);
    return;
  }
  copied.set(name, pkg.version);
  await cp(path.dirname(manifest), 'runtime/node_modules/' + name, {
    recursive: true, filter: source => !source.includes(path.sep + 'node_modules' + path.sep + name + path.sep + 'node_modules' + path.sep),
  });
  for (const dependency of Object.keys(pkg.dependencies || {})) await copyPackage(dependency, createRequire(manifest));
}
await copyPackage('tesseract.js');
for (const language of ['eng', 'fra', 'ara', 'rus', 'deu']) {
  const source = path.dirname(require.resolve('@tesseract.js-data/' + language + '/package.json'));
  await copyFile(path.join(source, '4.0.0_best_int', language + '.traineddata.gz'), `runtime/tessdata/${language}.traineddata.gz`);
  await cp(source, `runtime/language-notices/${language}`, { recursive: true, filter: file => !file.endsWith('.gz') });
}
