---
version: "2026.12.01.1"
date: "2026-11-30"
channel: "stable"
---

# QCut v2026.12.01.1

### Fixed

- Linux x64 desktop packages now rebuild and check the native terminal addon used by the Agent panel. A package missing the addon previously left **Start Agent** at **No agent running**. (#544, #546)
- The Codex plugin updater can read available-plugin catalogs up to 32 MiB, including entries from custom marketplaces. Large catalogs previously stopped the update check with `stdout maxBuffer length exceeded`. (#545, #547)
