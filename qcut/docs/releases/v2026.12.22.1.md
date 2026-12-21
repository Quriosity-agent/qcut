---
version: "2026.12.22.1"
date: "2026-12-22"
channel: "stable"
---

# QCut v2026.12.22.1

### Added

- QCut now has independent CLI renderers for 520 transition presets on macOS, including 38 additions in this release. 519 can route automatically when the host and matching assets are available. Convergence is experimental in the CLI and keeps the native renderer on the timeline. (#553)
- Batch up to 32 background clicks and field edits in one pointer sequence. Named cursors share a single input session per window. Use the new keyboard hold option for immediate key release in automation. (#553)

### Improved

- Accelerated Arc Flash and several blur effects. Refined highlights, palette sampling and frame timing in Gold Spots, Box Zoom and Spring Flare. Reimport the local palette assets for the updated Box Zoom and Spring Flare effects. (#553)
- Reduced repeated preview work during audio edits. Batch operations check focus and accepted text, report partial completion and stop on an invalid edit. Recordings and failure screenshots follow the selected window. (#553)
