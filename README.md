# DjVu Reader

Read `.djvu` and `.djv` documents directly in Visual Studio Code on Windows and Linux.
The decoder is included: no external viewer, command-line tools, or network connection required.

## Features

- Single-page and bundled multipage DjVu documents.
- Previous/next page, jump to page, fit width, fit page, and zoom.
- Rotate pages in 90-degree steps.
- Navigate embedded bookmarks.
- Read and copy embedded OCR text; search across document pages.
- Restore page, zoom, rotation, and sidebar state when VS Code restores a webview.
- Theme-aware interface, keyboard controls, and separate split-editor views.
- Read-only viewing with no telemetry or document uploads.

## Open a document

Click a `.djvu` or `.djv` file in Explorer, or run **DjVu Reader: Open Document**
from the Command Palette. Uppercase file extensions are supported too.
If another editor is selected, right-click the tab and choose **Reopen Editor With → DjVu Reader**.

To install a downloaded VSIX, run **Extensions: Install from VSIX…** in the
Command Palette and select the package. The same VSIX works on Windows and Linux.

## Controls

| Key (while the document area has focus) | Action |
| --- | --- |
| Left / Right or Page Up / Page Down | Previous / next page |
| Home / End | First / last page |
| + / − | Zoom in / out |
| 0 | Fit page |
| R | Rotate clockwise |
| T | Toggle OCR text and search |
| Ctrl+F / Cmd+F | Focus document text search |

Search reads text already embedded in the document. It does not run OCR on images.
Search results link to matching pages; the text panel allows selecting and copying text.

## Limits in version 0.1

- Indirect (multi-file) DjVu documents must first be bundled into one `.djvu` file.
- Scans without an embedded text layer cannot be searched or copied as text.
- The viewer shows one page at a time; annotations, printing, export, and continuous scrolling are not included.
- The default file limit is 256 MiB, configurable through `djvuReader.maxFileSizeMB`.
  Pages above 40 megapixels are rejected to limit memory use. Decoding operations time out after 60 seconds.
- View state is saved through VS Code's webview state API. Closing a tab permanently may discard its state.
- VS Code desktop 1.90 or later is required. VS Code for the Web is not currently packaged.

## Development

Use Node.js 22 or later.

```sh
npm ci
npm run build
npm test
npx playwright install chromium
npm run test:browser
npm run test:extension
npm run package
```

Linux extension-host tests need a graphical display, for example `xvfb-run -a npm run test:extension`.
Press F5 in VS Code to launch an Extension Development Host after building.
CI tests the viewer and extension on Windows and Linux and produces a universal VSIX.

## License and privacy

GPL-2.0-or-later. Decoding uses [DjVu.js](https://github.com/RussCoder/djvujs).
The package includes the decoder's source, build script, lockfile, and license notices.
See `third_party/README.md` for provenance and reproduction instructions.

Documents are processed locally in a web worker. No telemetry, tracking, external
document links, or network services are used. The extension only exposes its own
viewer assets and the selected document to the webview.
