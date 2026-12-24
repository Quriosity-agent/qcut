---
version: "2026.12.25.1"
date: "2026-12-24"
channel: "stable"
---

# QCut v2026.12.25.1

### Added

- Use more installed Lumi and Seek effects in QCut’s independent renderer on macOS, including animated photo layouts, camera moves, light trails, and glitch effects. The matching effect packages are still required. (#558)

### Fixed

- Improved frame selection when seeking or changing speed in effects that use image sequences or video textures. (#558)
- Reduced visible seams around moving panels and improved the timing of glow, blur, and camera motion during preview and export. (#558)
- Reused static layers across frames to speed up multi-layer photo effects. (#558)
