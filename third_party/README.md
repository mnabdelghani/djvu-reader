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
