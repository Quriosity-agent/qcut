---
version: "2026.12.23.2"
date: "2026-12-23"
channel: "stable"
---

# QCut v2026.12.23.2

### Added

- On compatible Macs, use Local Models to install the v5.1 Core ML skin masks and the portrait and sky models. Downloads require access to the private model repository. Verified packs work offline. (#556)
- Apply more filters locally, including portrait looks, vinyl grain, polarizer and atmospheric blur. Export a portrait or sky mask as a PNG or a lossless FFV1 video from the CLI. (#556)

### Fixed

- Preview discards queued frames when you seek and resets the portrait mask on the first decoded frame, including on stabilized clips. (#556)
- Automatic Core ML selection now checks the full set of landscape and portrait shapes. Cancelling the last active download leaves the previous installation available. (#556)
- Corrected saturated green pixels in the Old Paradise filter. (#556)
