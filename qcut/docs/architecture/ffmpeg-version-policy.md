# FFmpeg Version Policy

## Native desktop

QCut desktop packages use FFmpeg and FFprobe 9.1 on every supported native
target. `scripts/ffmpeg-binaries.json` is the only source of binary URLs,
archive SHA256 digests, required build flags, and platform hardware acceleration
checks.

Changing a URL, digest, version marker, codec capability, or hardware capability
invalidates the staged-binary receipt. Release builds must execute the host
binary and verify its version, build configuration, and hardware accelerators.
Non-host targets receive the same static version and build-flag checks before
packaging.

Windows and Linux artifacts use BtbN's retained month-end auto-builds. Ordinary
daily auto-builds expire after the upstream retention window and must not be
pinned in the manifest; the manifest regression tests enforce month-end release
tags alongside immutable URLs and SHA256 digests.

The CapCut fixture version in `scripts/capcut-e2e/runtime.ts` is checked
against the native manifest. Regenerate comparisons when updating the pin.
A previous fixture remains valid evidence for its original toolchain only.

## WebAssembly

FFmpeg.wasm remains on `@ffmpeg/core` 0.12.10, whose upstream build uses FFmpeg
5.1.4. Its version is independent of the native 9.1 rollout. Upgrading the
WebAssembly core requires a separate custom build and browser tests for
codecs, memory, workers, export, and performance.

The WebAssembly package version and underlying FFmpeg version are recorded in
the native manifest so dependency changes cannot silently imply that the core
was upgraded.
