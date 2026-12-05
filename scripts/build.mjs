import { rollup } from 'rollup';
import commonjs from '@rollup/plugin-commonjs';
import { nodeResolve } from '@rollup/plugin-node-resolve';
import { copyFile } from 'node:fs/promises';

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
