---
version: "2026.12.21.1"
date: "2026-12-21"
channel: "stable"
---

# QCut v2026.12.21.1

### Added

- On supported Macs, QCut can render transitions locally in the timeline preview and during export. Choose adjacent clips on the same track to apply a transition. (#552)
- Use `qcut transition doctor --engine independent` to check which transitions are available. To render two clips from the command line, use `qcut transition render --engine independent` with a preset and input paths. (#552)

### Changed

- The independent renderer streams frames through one process across multiple cuts. It checks the preset ID and resource version so a different local asset cannot silently replace a selected effect. (#552)
- With Metal available, the macOS build includes 248 effects. Compiling the repository recipes adds 14 more. Another 220 require media prepared locally from matching assets. Those assets are not included in the release. (#552)
