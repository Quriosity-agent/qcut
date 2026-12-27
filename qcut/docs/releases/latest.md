---
version: "2026.12.28.1"
date: "2026-12-27"
channel: "stable"
---

# QCut v2026.12.28.1

### Added

- Open AI Studio from Home or Projects to work on a QCut Web canvas inside the desktop editor. Return to your local projects and reopen Studio to resume where you left off. (#563)
- Use `qcut studio open` and `qcut studio current` to open and identify the visible canvas. With the separate `wzrd` CLI installed and signed in, use `qcut studio node` to list, inspect, create, edit and connect nodes without starting generation. (#563)
- Preview the cost of a node with `qcut studio run --node <id>`. Submitting a run requires explicit confirmation, the matching cloud project ID and a request ID. (#563)
- Bring an existing result into a local project's media library with `qcut studio import --node <id> --project-id <local-id>`. This does not add a clip to the timeline. (#563)
