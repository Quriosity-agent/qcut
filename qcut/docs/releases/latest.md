---
version: "2026.12.31.5"
date: "2026-12-31"
channel: "stable"
---

# QCut v2026.12.31.5

### Added

- Adjust leg slimming and length directly on a video clip in the independent portrait editor. Mark both hips, knees and ankles on the first visible frame, or import a reviewed track. Change either slider without rendering a replacement clip.
- Save left and right leg motion with the project. Tracking follows the source time through trims and seeks, and stops applying the adjustment when a leg is lost.

### Improved

- Keep leg adjustments aligned with stabilized footage and preserve transparent edges. For clips using only tracked legs and stabilization, paused previews use the export renderer once motion analysis is ready.
- Keep the clip’s leg track when applying a face preset.
