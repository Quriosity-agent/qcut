---
version: "2026.12.29.3"
date: "2026-12-29"
channel: "stable"
---

# QCut v2026.12.29.3

### Added

- Install and verify 147 private font files from Font Lab or with `qcut text-lab install-fonts`. The first download requires access to the private font repository. The editor and CLI share the same local cache, so you can use installed fonts offline. Search them with `qcut text-lab fonts --query "黑体"`. (#575)

### Fixed

- Automatic exports now load private fonts used by visible text before rendering. When the preview canvas can render the whole edit, exported titles keep the same glyphs as the preview. Missing fonts are reported before encoding. (#575)
- Font Lab distinguishes a permissions error from a missing offline font pack. Reopening the panel after a failed check refreshes the list of readable fonts. (#575)
