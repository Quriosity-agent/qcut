---
version: "2026.12.29.2"
date: "2026-12-29"
channel: "stable"
---

# QCut v2026.12.29.2

### Added

- Choose **21:9** in the preview ratio menu or use `qcut editor project update-settings --ratio 21:9` (also accepts `7:3`). The new 2520 x 1080 preset keeps ultrawide footage such as 1470 x 630 at its exact ratio. The 2.35:1 preset remains available separately. (#573)

### Fixed

- Timeline batches that identify clips by media ID now use the file name from the media library instead of labeling each clip "Media". Explicit clip names and source names still take precedence. (#573)
