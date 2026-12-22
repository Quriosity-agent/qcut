---
version: "2026.12.23.1"
date: "2026-12-23"
channel: "stable"
---

# QCut v2026.12.23.1

### Added

- Install and check local model packs for shot detection, photo and video body shaping, and v5.0 filter masks from the desktop menu or CLI. Downloads require access to the private model repository. Installed packs work offline. (#555)
- On compatible Macs, install the independent beauty runtime and video tracking policy together. Open editors pick up the new runtime without a restart. (#555)

### Fixed

- The preview keeps the source video visible and explains how to recover when a face effect cannot identify a single subject. Export still stops if the subject is ambiguous. (#555)
- v5.0 filters keep their existing mask provider during installation and only switch automatically when both models and an executable Python are available. (#555)
