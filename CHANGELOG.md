# Changelog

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
