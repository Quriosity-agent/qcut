---
version: "2026.12.31.1"
date: "2026-12-30"
channel: "stable"
---

# QCut v2026.12.31.1

### Fixed

- On Mac, 16 standard transitions now use the matching Transition Lab renderer at their default settings. Preview and export keep custom settings when you edit a preset. Three presets need Metal support and three need locally installed media. (#577)
- Page turns, dissolves and animated masks now follow the reference timing more closely. Improved antialiasing reduces bright edges on translucent cards. QCut refreshes affected cached previews automatically. (#577)
