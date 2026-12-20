---
version: "2026.12.20.1"
date: "2026-12-20"
channel: "stable"
---

# QCut v2026.12.20.1

### Added

- Up to 12 named virtual cursors can appear in each editor window. Each cursor has its own color, label, position and drag trail. Use `editor:pointer:swarm` to move several cursors together to coordinates or snapshot references. (#550)
- Use `--pointer-id` to move a cursor, click, drag a clip, scroll, inspect its state or hide it. A sequence can assign different steps to different cursors. Omitting the name on `editor:pointer:hide` clears all cursors in the selected window. (#550)

### Changed

- QCut sends clicks, drags and keystrokes in order within each window. The recorder follows the last cursor that sent input. Moving a group of cursors together sends no clicks or keystrokes. (#550)
- The CLI checks that the editor supports named cursors before sending a command. Expired input requests leave the queue without sending late clicks or keystrokes. (#550)
