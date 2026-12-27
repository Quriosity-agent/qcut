---
version: "2026.12.28.2"
date: "2026-12-27"
channel: "stable"
---

# QCut v2026.12.28.2

### Added

- The macOS editor and `qcut effect-lab` now support 85 more effects through the independent renderer, bringing the catalog to 944. New choices include 粒子消散, 循环开门, 对焦DV and VHS. Each effect requires matching local resources. (#562)
- Authorized users can install Video Portrait Masks for Effects and 3D Face Fitting for Effects through Local Models. Once installed, these models work offline for effects such as 高光时刻 and 鼻血. (#562)

### Improved

- 空间扰动 now keeps the previous subject mask through brief gaps in detection, reducing flicker during movement. (#562)
