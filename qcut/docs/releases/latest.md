---
version: "2026.12.13.1"
date: "2026-12-13"
channel: "stable"
---

# QCut v2026.12.13.1

### Added

- A clip's `crop` and its `flipHorizontal` and `flipVertical` are in the timeline: `timeline export` shows them, and `element patch`, `timeline apply` and a batch add set them. `crop` is `{top, right, bottom, left}`, the fraction of the canvas cut from each side (0 to 0.95, two facing sides under 0.99 together; a side left out is not cut). They could be set in the editor's panels only, and a timeline written out and applied again lost them. (#548)

### Fixed

- The native export draws a clip's crop and its flips, on the main track and on an overlay, in the order the preview does: cut in the clip's own frame, then mirrored, then scaled, rotated and moved. It used to write the whole picture, unflipped, with no warning. (#548)
- The native export fades a main-track clip that has opacity keyframes. A fade to black made with two linear keyframes exported at full brightness, with no warning, while the preview and the renderer engine faded. Every output frame now has the level the preview shows on it, a still, a held frame of a screen recording, the last frame of a source that ends early and the frames of a clip whose rate is not the timeline's included. (#548)
- An export no longer leaves out, without a word, what the native engine cannot draw. A timeline with a masked, keyed or perspective-warped clip, a clip's in, out or combo animation, a reversed clip, a freeze frame, a speed curve, a main-track clip with keyframes other than straight-line position and opacity ones, or an effect layer is now exported by the editor window, with the engine its own export dialog would use. The native engine wrote the file as if none of it were there: the timeline snapshot it draws from has no field for most of these, and the rest it never read for the picture. `timeline export` lists the first group per clip in `rendererOnlyVisuals`. The editor's engines take no range, bitrate or `--keep-temp`, so an export that passes one of them on such a timeline is refused, naming the setting, where it used to finish with the wrong picture. (#548)
