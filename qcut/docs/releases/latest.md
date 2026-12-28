---
version: "2026.12.28.3"
date: "2026-12-28"
channel: "stable"
---

# QCut v2026.12.28.3

### Added

- In the Media panel, choose **Sync from AI Studio** to link a cloud canvas to the open local project. Sign in with a separate `wzrd` CLI that supports `wzrd project sync`. QCut checks for changes when you link or reopen the project and once a minute while it stays open. (#566)
- Images, video and audio appear in the media library without adding clips to the timeline. Open the download folder to find original uploads, generated files, subtitles, documents and an offline canvas index. Sync is one-way and skips duplicate media. (#566)
- Use **Sync now** to verify downloaded files and recover missing or damaged copies. Pausing sync or unlinking a canvas keeps the local files. (#566)
- Control the same workflow from `qcut studio sync` with `bind`, `status`, `now`, `pause`, `resume` and `unbind`. Use `--wait-ready` with `bind`, `status`, `now` or `resume` to wait for imports and detect incomplete results. (#566)
