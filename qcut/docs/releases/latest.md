---
version: "2026.12.27.1"
date: "2026-12-26"
channel: "stable"
---

# QCut v2026.12.27.1

### Added

- The independent renderer on macOS now lists 859 effects, up from 691. The 168 additions include face reactions, animated accessories, body trails and portrait overlays. Rendering requires matching effect resources. Tracking and segmentation also need local models, available to authorized users through Model Manager. (#560)
- Use `qcut effect-lab list-independent --catalog-only --json` to browse effects before installing resources. Omit `--catalog-only` to check which ones are ready on this computer. (#560)
- Use `--effect-input` to supply additional images or clips to a multi-input effect. Choose an `.mkv` output for lossless FFV1 video with transparency and the original audio streams. (#560)

### Fixed

- Improved face tracking during quick turns and corrected animation timing when a tracked subject leaves the frame and returns. (#560)
- Preserved the original still-photo body renderer when updating face tracking for video effects. (#560)
