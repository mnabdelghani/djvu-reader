# Changelog

## 0.3.0 — local preview

- Reorganized the viewer into collapsible Home, Comment, and View tools, a left navigation rail, and a compact bottom bar for page navigation and zoom.
- Added lazy page thumbnails, a hand tool, temporary Space dragging, and pointer-anchored Ctrl/Cmd wheel zoom.
- Preserve the reading position during zoom and panel changes and restore scroll position when reopening the webview.
- Added Reading mode, keyboard tab navigation, and responsive panels for narrow editors. Page Up/Down now scroll a screen in continuous mode.
- Moved OCR settings into a collapsed section and refreshed the comments panel while retaining annotations, offline OCR, the selected icon, and extension identity.
- Prepared for local testing; not published to the Marketplace.

## 0.2.9

- Restored the second original icon: the dark blue reading panel with cyan highlight and scroll indicator.
- Retained the app name jvu and matched the extension listing banner to the selected design.

## 0.2.8

- Refined the eye into a balanced rounded shape with a centered black pupil and thin yellow outline.
- Reduced the uppercase J to balance the dJvu title while preserving the screen, palette, address text, and equation.

## 0.2.7

- Lowered the eye, filled its interior white, and attached a black semicircular pupil to its front edge.
- Enlarged the reading screen while retaining the purple palette, address bar, dJvu lettering, and Fermat equation.

## 0.2.6

- Refined the icon with a purple background, thin yellow eye contours, a white eye arc with a black pupil, and a thin silver screen border.
- Added the orange address bar labeled djvu.infinity.reader and black dJvu lettering with a prominent J, while retaining the Fermat equation.
- Matched the extension listing banner to the purple icon palette.

## 0.2.5

- Renamed to **jvu**.
- New icon based on the hand-drawn eye-and-screen concept, with cobalt, teal, amber, and coral accents, a centered pupil, and the Fermat equation xⁿ + yⁿ = zⁿ (n > 2).
- Preserved extension identity, settings, and annotation compatibility.

## 0.2.4

- Renamed to **Jve** with a bright blue frame, cyan header line, and a blue eye looking at a screen.
- Updated visible branding while preserving the extension identifier, settings, and annotation format.

## 0.2.3

- Renamed to **DjVu Lens** with an electronic reading-panel icon in ink blue, cool white, and cyan.
- Updated visible branding while retaining the extension identifier, settings, and annotation format.

## 0.2.2

- New name: **DjVu Atlas**, with a professional navy, ivory, and mint book icon.
- Updated extension listing, viewer header, commands, settings, and documentation.
- Existing extension identifiers, settings, and sidecar formats are retained for upgrades.

## 0.2.1

- Turn off **Snap to text** to highlight or underline an exact equation area without relying on OCR.
- Math-symbol picker for comments, with Unicode symbols and plain-text LaTeX preserved in sidecars.
- Explicit math OCR limitations and a button to return from text reading to the original page.

## 0.2.0

- Continuous scrolling with lazy page rendering, plus single-page and text reading views.
- Text and area highlights, underlines, and editable comments saved in a same-stem `.annotations.json` sidecar.
- Offline OCR for English, French, Arabic, Russian, and German; optional automatic recognition and cancellable missing-page recognition.
- Cached searchable OCR text, selectable word overlays, and rotation-aware annotation coordinates.
- Contrast adjustment, actual-pixel zoom, and adjustable fonts and sizes in the text reading view.
- Atomic sidecar replacement, document fingerprint validation, split-editor updates, and external-edit conflict detection.
- Extension distribution now uses GPL-3.0-or-later; bundled components retain their original licenses.

## 0.1.0

- Initial offline DjVu viewer for VS Code desktop on Windows and Linux.
- Page navigation, fit modes, zoom, rotation, bookmarks, embedded text, and document text search.
- Read-only custom editor with scoped resource access and background decoding.
