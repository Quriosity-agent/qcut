---
version: "2026.12.22.2"
date: "2026-12-22"
channel: "stable"
---

# QCut v2026.12.22.2

### Added

- On macOS, the independent filter renderer now supports film and edge soft light, paper textures, and an animated steam overlay that follows the playhead. (#554)
- The filter library identifies which skin mask provider a dual-LUT filter uses. Experimental ONNX and Core ML options require local models. Model weights are not bundled with QCut. (#554)

### Fixed

- Preview and export now keep the selected skin mask provider. Draft export checks that the provider matches the saved filter. (#554)
- The experimental v5.0 worker reports unsupported frame proportions and keeps running for the next supported frame. Use 16:9 or 9:16 footage with the current models. (#554)
