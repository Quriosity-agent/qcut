---
version: "2026.12.21.2"
date: "2026-12-21"
channel: "stable"
---

# QCut v2026.12.21.2

### Added

- Automate repeated editor clicks with `--hold-ms`. Set both `--duration-ms 0` and `--hold-ms 0` for immediate clicks, or batch several named cursors in one `editor:pointer:sequence` command. (#551)
- Record timestamped Electron test videos and compare multi-track audio, color grading and subtitle workflows with the new desktop tests. (#551)

### Fixed

- Apply a basic color grade to all eligible clips even when color wheels are disabled. Each destination keeps its masks and keyframes. Locked tracks and audio are skipped. (#551)
- Match static ellipse and rectangle mask feathering more closely between preview and export, including near frame edges. (#551)
- Accept the `2k` and `4k` recording presets. On supported systems, UHD screen recording uses H.264 to keep the final actions in the video. (#551)
- Handle repeated stop requests and stalled writes without finalizing a recording twice. If MP4 conversion fails, the pointer CLI reports the failure and preserves the original capture. (#551)
