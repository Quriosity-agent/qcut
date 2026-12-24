---
version: "2026.12.24.1"
date: "2026-12-24"
channel: "stable"
---

# QCut v2026.12.24.1

### Added

- Choose QCut independent rendering in Effect Lab or the CLI. The editor saves the renderer and slider settings with each effect. Available effects depend on the platform and installed resources. (#557)
- Apply an effect to a single clip before compositing other tracks, or apply it to the whole frame. Effects that use earlier frames can now rebuild their history after a seek or a settings change. (#557)

### Fixed

- Foreground overlays stay clear of effects applied to a background clip. Switching preview segments no longer forces a full replay of continuous footage. (#557)
- On Macs without accelerated OpenGL, the effects renderer can use software rendering. Five noise effects use the CPU to keep repeated frames consistent. (#557)
- Text rendering on Windows now retries brief file access conflicts when another process releases the cache lock. (#557)
