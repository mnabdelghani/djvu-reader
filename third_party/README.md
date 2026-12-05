# Vendored decoder

`djvujs/src` is the unmodified library source from https://github.com/RussCoder/djvujs
at commit `eca3e69c966f3b7fcf0453f39029bc1e409fea8a`.
The library is GPL-2.0-or-later. Original license and attribution files are in `djvujs/`.

The build bundles this source and pngjs 5.0.0 using Rollup. pngjs is MIT-licensed;
its source is included in `pngjs/` and its license is copied here during the build.
The exact package versions are in the root lockfile, also included in the VSIX as
`third_party/build-package-lock.json`. When rebuilding from an unpacked VSIX, first
copy that file to `package-lock.json`. To recreate `media/djvu.js`, run `npm ci && npm run build`.
Decoder source, build script, lockfile, and notices are included in the VSIX.


## Offline OCR runtime

The build copies the following pinned npm packages and their runtime dependencies into
`runtime/node_modules`, including each package's license files. These are independent
of the development dependencies excluded from the VSIX.

- [Tesseract.js 7.0.0](https://github.com/naptha/tesseract.js/tree/v7.0.0), Apache-2.0.
- [tesseract.js-core 7.0.0](https://github.com/naptha/tesseract.js-core/tree/v7.0.0),
  Apache-2.0; includes the WASM Tesseract/Leptonica runtime and notices.
- `@tesseract.js-data/eng`, `fra`, `ara`, `rus`, `deu`, each version 1.0.0:
  the `4.0.0_best_int` trained models, copied to `runtime/tessdata`.
  Model notices and package metadata are in `runtime/language-notices`.
  Upstream [Tesseract language data](https://github.com/tesseract-ocr/tessdata_best) is Apache-2.0.

The precise transitive dependency versions and integrity hashes are recorded in
`third_party/build-package-lock.json`. Run `npm ci && npm run build` to reproduce
both the decoder bundle and offline OCR runtime. No generated runtime files need
manual edits. The extension is distributed under GPL-3.0-or-later, using the
later-version option offered by DjVu.js; individual dependencies retain their licenses.
