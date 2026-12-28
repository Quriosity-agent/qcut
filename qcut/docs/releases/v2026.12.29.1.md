---
version: "2026.12.29.1"
date: "2026-12-28"
channel: "stable"
---

# QCut v2026.12.29.1

### Added

- After a sync, the cloud dialog in **Media** lists AI Studio results by canvas node, with every synced version of each one. Choose the version you prefer for each node. Your choice is kept after another sync or a restart. (#570)
- Source and translated subtitles appear with the video they belong to. Subtitles that could match several videos, or none, are listed separately. (#570)
- Use `qcut studio assets list` and `qcut studio assets select` to inspect and choose versions while the local project is open. Both work offline from the last sync, and the open dialog shows choices made from the command line. (#570)
- A choice is saved only in QCut on this computer, not in the project folder. It does not change the timeline, apply subtitles or update the cloud canvas. (#570)
- If a chosen file is removed or its content changes, QCut marks it unavailable instead of switching to another version. (#570)
