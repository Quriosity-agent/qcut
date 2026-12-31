---
version: "2026.12.31.3"
date: "2026-12-31"
channel: "stable"
---

# QCut v2026.12.31.3

### Fixed

- Keep the selected export size and frame rate across mixed camera clips. Apply each clip’s orientation, keep rotated portrait shots filled and avoid mixing the original sound twice.
- Match paused previews to the exported frame at title boundaries. Show the selected export engine and the saved project’s actual location.

### Improved

- Check an exported video from the CLI with `editor:export:check`. Inspect the file’s dimensions, timing, picture and audio. Optionally compare it with paused preview frames or a reference mix.
- Review short ranges and export a WAV master. Reuse unchanged picture and audio on compatible repeat exports with `--reuse-render`.
- Distinguish library items from timeline clips and the edit range from the finished cut. Preview batch edits before applying them and reject changes against an outdated timeline.
