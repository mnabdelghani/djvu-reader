<img src="media/jvu-icon.png" alt="jvu icon" width="96" height="96">

# jvu

**Read. Mark. Revisit.**

Read and annotate `.djvu` and `.djv` documents in Visual Studio Code on Windows and Linux.
The decoder, OCR engine, and five OCR languages are included. No external viewer,
native tools, language downloads, or online OCR service are needed.

Previously named **DjVu Reader**, **DjVu Atlas**, **DjVu Lens**, and **Jve**. The extension identifier remains `local-preview.djvu-reader`,
so installing this update replaces the earlier version and keeps its settings and annotations.

## Install and open

Download the VSIX from [GitHub Releases](https://github.com/mnabdelghani/djvu-reader/releases).
In VS Code, run **Extensions: Install from VSIX…** in the Command Palette and select it.
The same package works on Windows and Linux; installing it does not require a Marketplace account.

Click a DjVu file in Explorer, or run **jvu: Open Document**.
If another editor opens, right-click the tab and choose **Reopen Editor With → jvu**.
Uppercase file extensions are supported.

## Scroll and read

- **Home**, **Comment**, and **View** group the tools by task. Click the top-right chevron to collapse the tools; click a tab to bring them back.
- Page navigation, view mode, rotation, and zoom stay in the bottom bar. Open page thumbnails or embedded bookmarks from the left rail; comments and search open on the right.
- Continuous scrolling is the default. The page number follows your position; only nearby pages retain rendered canvases.
- Choose **Single page** or **Text view** from the bottom view menu.
- Fit width, fit page, zoom, actual pixels, rotation, page jumps, and embedded bookmarks are available.
- Use **Hand** to drag the page, or hold Space temporarily while reading. Ctrl+wheel / Cmd+wheel zooms around the pointer; toolbar zoom keeps your reading position anchored.
- **View → Reading mode** hides the tools and side panels. Press Escape to return.
- **Find & OCR** searches embedded text and cached OCR results. Expand **Offline OCR** and use **OCR missing pages** first to search scans without text.
- Scroll position, zoom, rotation, panels, active tool tab, collapsed tools, reading font, and OCR preferences are restored when VS Code restores the webview.

## Highlight, underline, and comment

Select words on a page and click **Highlight**, **Underline**, or **Note**.
For scans without text, click the same buttons with no text selected and drag a rectangle; Note also accepts a click. The **Comment** tab contains the color and area-tool options.
When text coordinates are available, area highlights and underlines snap to words.
Turn off **Snap to text** to mark an exact area around an equation or diagram; this
keeps the complete formula selected even if its OCR text is incomplete.
Click an existing mark to edit its comment, or use **Comments** to navigate, edit comments, and delete marks.
Comments support Unicode, including Arabic, Cyrillic, and mathematical symbols.
Open **Insert math symbol** in the comment dialog to insert symbols such as ∑, ∫, √,
∞, ≤, ≥, and Greek letters. LaTeX can also be saved as plain text in a comment.

Changes save automatically beside the document:

```text
book.djvu
book.annotations.json
```

The JSON sidecar contains annotations, page coordinates, OCR text and word boxes, and a SHA-256
fingerprint identifying the original document. The DjVu file is never modified. Keep the files
together when moving them. Renaming requires updating the sidecar filename and its `document.name`.
Two documents with the same stem in one folder share the same sidecar path; their fingerprints
prevent accidental mixing. Give them distinct stems if you want annotations for both.

The folder must be writable. Save failures are shown in the footer; failed comment edits remain
in the dialog. Malformed sidecars, mismatched documents, and external changes are not silently
overwritten. After editing a sidecar externally, reload the viewer before making further changes.
Split editors share annotation updates. Simultaneous writes from separate VS Code processes are
not coordinated; avoid editing the same sidecar in multiple applications at once.

## Offline OCR

Open **Find & OCR**, expand **Offline OCR**, and select the relevant languages:
**English, French, Arabic, Russian, German**. English is selected initially.

- **OCR this page** recognizes the current page, including pages with existing text that you want to replace in the reading view.
- **OCR missing pages** processes pages without embedded text or cached OCR, sequentially.
- **Automatically OCR pages without text as I read** enables recognition as you navigate. It is off by default.
- **Stop OCR** cancels the current job. Completed pages remain saved.

Rotate sideways scans upright before running OCR. Recognition uses the displayed orientation;
word boxes are stored in source coordinates so annotations remain aligned after rotation.
Results are saved in the sidecar and reused on reopening. If OCR succeeds but saving fails,
the result remains available in that viewer session and the failure is shown.
Select fewer languages when possible for faster, more accurate recognition. OCR can make mistakes,
especially with damaged scans, mixed scripts, tables, handwriting, and mathematical notation.

## Mathematical notation

The original page image preserves mathematical symbols, fractions, superscripts,
matrices, and equation layout. Area highlights, underlines, and comments work on
formulas even without OCR. Embedded Unicode math text is retained when supplied
by the document.

The bundled language OCR is not a mathematical equation recognizer. It may omit or
confuse symbols and does not produce LaTeX or reconstruct two-dimensional formulas.
The text reading view provides **View original page** for checking recognition.
The comment symbol picker inserts characters manually; it does not add math OCR.
Reliable conversion of scanned equations to editable LaTeX needs a separate engine.
Tesseract's legacy `equ` model is listed as equation *detection*, not a drop-in
LaTeX recognizer: see [Tesseract data documentation](https://tesseract-ocr.github.io/tessdoc/Data-Files).

## Image clarity and fonts

DjVu pages are rendered as images, even when they contain an embedded OCR text layer.
Changing a font cannot repair the original scanned letters.

In the **View** tab, **Contrast** adjusts the displayed scan; **Actual pixels** avoids downscaling source pixels.
Neither changes the document or invents missing detail. **Reset** restores normal contrast.
For cleaner letters, use **Text reading view** with the serif, sans serif, or monospace font
and adjustable font size. Arabic uses automatic text direction. This view reflows recognized
text; it does not reproduce the original page layout, equations, or illustrations.
No additional setup is required for these controls.

## Keyboard controls

The document area must have focus, except for the search shortcut.

| Key | Action |
| --- | --- |
| Left / Right | Previous / next page |
| Page Up / Page Down | Scroll one screen; previous / next page in Single page mode |
| Home / End | First / last page |
| H / V | Hand tool / select text |
| Hold Space and drag | Temporarily pan the page |
| Ctrl+wheel / Cmd+wheel | Zoom around the pointer |
| + / − | Zoom in / out |
| 0 | Fit page |
| R | Rotate clockwise |
| T | Toggle text and search |
| Ctrl+F / Cmd+F | Focus document text search |
| Ctrl+F1 | Collapse / expand tools |
| Escape | Exit Reading mode, or return to text selection |

## Limits

- Single-page and bundled multipage files are supported. Indirect (multi-file) DjVu documents must first be bundled.
- Printing and export to PDF are not included.
- Default file limit: 256 MiB, configurable through `djvuReader.maxFileSizeMB`.
- Maximum 10,000 pages; individual pages above 40 megapixels are rejected. Decode operations time out after 60 seconds.
- OCR images are reduced to at most 12 megapixels. Each recognition job times out after three minutes.
- Sidecars are limited to 32 MiB and 20,000 annotations. Very large OCR caches may reach this limit.
- Closing a tab permanently may discard its view position; annotations and saved OCR remain on disk.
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
npm run test:ui
npm run package
```

Linux extension-host and UI tests need a graphical display, for example `xvfb-run -a npm run test:ui`.
Press F5 in VS Code to launch an Extension Development Host after building.
CI tests Windows and Linux, including real VS Code annotation writes and OCR, and packages a universal VSIX.

## License and privacy

GPL-3.0-or-later. Decoding uses [DjVu.js](https://github.com/RussCoder/djvujs);
OCR uses [Tesseract.js](https://github.com/naptha/tesseract.js).
Third-party components retain their own licenses. See `third_party/README.md` for versions,
provenance, license notices, and reproduction instructions.

The viewer decodes documents in a local web worker. OCR runs in the VS Code extension host;
with Remote SSH, WSL, or containers, that means the remote environment hosting the extension.
No document uploads, telemetry, external document links, or online OCR services are used.
The webview receives only the selected document and the extension's viewer assets.
