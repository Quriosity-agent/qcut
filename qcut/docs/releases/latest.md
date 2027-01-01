---
version: "2027.01.01.1"
date: "2027-01-01"
channel: "stable"
---

# QCut v2027.01.01.1

### Improved

- Keep a recorded camera layout and its timing when you move a transition between the timeline, preview and export. The CLI can replay the same camera moves. (#587)
- Check that a recorded flash effect fits the chosen duration and frame rate before applying or exporting it. If the recording does not fit, the editor keeps the original cut and undo history. (#587)

### Fixed

- Reduced bright edge artifacts on rotating panels, particle dissolves and animated masks. Corrected the timing of several camera moves and refreshed cached previews when their source files change. (#587)
- Included the leg adjustment data required by the CLI container build. (#586)
