---
version: "2026.12.26.1"
date: "2026-12-25"
channel: "stable"
---

# QCut v2026.12.26.1

### Added

- QCut’s independent renderer on macOS now recognizes 132 more effects, including audio-reactive overlays, animated layouts and face accessories. Matching effect packages are required. Portrait and face effects also require the appropriate local models. (#559)
- Angel halo and devil horns can follow two faces in the same shot. (#559)

### Fixed

- Reduced startup time for tracked effects and corrected the animation frame used when a face reappears. (#559)
- Improved audio-reactive effects during long seeks. Cancelling a preview no longer makes it wait for a shared audio mix to finish. (#559)
- Restored the shutter fade when a clip has no frame rate. (#559)
