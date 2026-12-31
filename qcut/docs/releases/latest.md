---
version: "2026.12.31.4"
date: "2026-12-31"
channel: "stable"
---

# QCut v2026.12.31.4

### Fixed

- Multi-screen spins, rising tiles and space collages keep the same layout when you revisit a cut or export the timeline. Each cut retains its own arrangement. (#582)
- Reduced stray pixels along overlapping panels, rotating cards and animated masks. Lightning flashes and particle dissolves now follow the source footage more closely. (#582)

### Improved

- Reproduce a camera layout with a seed or recorded random values in `qcut transition render --engine independent`. Supported presets can also replay animation start times. (#582)
- Reduced CPU rendering time for several projection, lighting and mask effects. (#582)
