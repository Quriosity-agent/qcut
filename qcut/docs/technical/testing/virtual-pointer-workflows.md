# Virtual pointer workflows in Electron

Use Playwright locators for ordinary text and numeric edits. For a series of clicks on stable, visible controls, the background pointer API can reduce latency. Named cursors keep independent positions. The editor still dispatches mouse and keyboard input in order within each window. A swarm only moves the visual cursors.

## Choosing an input path

A local run on an Apple M4 Pro with macOS 27.2.1 used one isolated Electron worker. Each driver performed a warm-up followed by 10 measured rounds in rotating order. Times below are median milliseconds for edits, assertions and restoration within a prepared project. Startup, importing, recording, cursor cleanup and export are outside the timer. These measurements cover short tasks on the supplied fixtures.

| Task | Playwright | Single | Named | Fast single | Fast named |
| --- | ---: | ---: | ---: | ---: | ---: |
| Mute two tracks, solo a third, then restore all three | 325 | 977 | 606 | 246 | 251 |
| Edit temperature and saturation, verify grayscale pixels, reset | 325 | 819 | 640 | 449 | 460 |
| Edit and bold an SRT cue, check its neighbor and restore | 229 | 868 | 626 | 380 | 375 |

These fixture timings predate configurable keyboard holds. Fast clicks set both movement and hold to zero. Playwright uses locator fill and Tab. The virtual input path focuses the target, selects all, inserts the string and presses Tab through the editor API. Their keyboard costs differ. Use the faster single or named path for repeated audio clicks and keep locator fill for field-heavy tests. A few milliseconds between fast single and fast named do not establish a concurrency benefit.

For the same six fast named clicks, six individual CLI launches took 1,407 ms versus 374 ms for one sequence. This separate test precomputes the visible coordinates, includes process startup, and checks all seven mix states after each run. Use a sequence when coordinates stay valid. Re-resolve targets after layout changes.

## Reproducing the measurements

From the qcut workspace, build with `bun run build`. Use separate output directories because Playwright cleans its output directory on each run.

```sh
QCUT_POINTER_ROUNDS=10 bun x playwright test pointer-workflows.e2e.ts --workers=1 --reporter=line --output=output/pointer-workflows
QCUT_POINTER_ROUNDS=10 QCUT_POINTER_BATCH=1 bun x playwright test pointer-audio-batch.e2e.ts -g "six named" --workers=1 --reporter=line --output=output/pointer-batch
```

The output folders contain per-round JSON files and the batch state trace. The default one-round smoke test omits warm-up. Timing runs accept 1–30 rounds and should run with video disabled. Each virtual action uses the isolated editor's authenticated HTTP bridge.

To opt in from the CLI, supply `--duration-ms 0 --hold-ms 0` to `editor:pointer:click`, or use a sequence with steps like the following. Replace the reference with a fresh editor snapshot target.

```json
[{"action":"click","pointerId":"Low","ref":"@e12","durationMs":0,"holdMs":0}]
```

Custom hold requires `state.pointer` 1.4.0 and accepts 0–10,000 ms before and after speed adjustment. The request timeout still applies to the complete operation. Omitted hold keeps the default press delay. Zero movement time on click goes directly to the destination. Drag, hover and the delay between double clicks keep their existing behavior.

## Keyboard timing

Use `qcut editor:keyboard:press --keys Tab --hold-ms 0` after focusing an editor input to release Tab immediately. The fast single and named test drivers also request immediate release for select-all and Tab. Both key events still reach the focused control. The default key hold is 35 ms and the separate gap between chords defaults to 45 ms.

Custom key holds require `state.pointer` 1.5.0. In a pointer sequence, set `holdMs` directly on a `press` or `keyboard:press` step. The sequence's top-level click hold does not propagate to keys.

```json
[{"action":"press","keys":["Tab","Shift+Tab"],"holdMs":0,"intervalMs":45}]
```

Key holds must be in the range 0–10,000 ms before and after speed adjustment. A custom hold must leave enough time for all key presses and gaps within the request deadline. The CLI preflights the timing and capability before dispatching the sequence. Omit the key hold for older editors.

## Real project checks

These are local medians in milliseconds from isolated copies of three existing projects. Each driver ran one warm-up and four timed rounds. Use the same saved state for each launch, rotate the driver order, disable recording and verify saved state after the editor has flushed changes. The two builds used separate launches. These small samples include editor load variation during edits.

| Tracks / elements | Task | Previous fast named | Fast named | Fast single | Playwright |
| --- | --- | ---: | ---: | ---: | ---: |
| 10 / 65 | Mix | 419 | 362 | 315 | 429 |
| 10 / 65 | Grade | 1748 | 1735 | 1543 | 1484 |
| 17 / 389 | Mix | 1456 | 1385 | 1395 | 1389 |
| 17 / 389 | Captions | 1271 | 1008 | 1032 | 1051 |
| 30 / 226 | Mix | 1591 | 1418 | 1490 | 1361 |
| 30 / 226 | Captions | 1351 | 1072 | 1081 | 1046 |

Mix toggles mute, solo and mute on three tracks, reverses the changes and checks every intermediate state. Grade sets temperature to 60 and saturation to −100 and restores both. Captions replaces one cue, toggles bold, checks the other cues and restores the original text and style. With the new preview code held constant, six interleaved rounds on the 10-track project measured 1789 ms with default key holds and 1346 ms with immediate release for grading. The click-only control varied from 314 to 323 ms.

A separate six-second portrait export with a muted track and a graded clip produced matching decoded video and PCM hashes for fast single and named inputs. Both streams differed from the unedited control. Multiple cursors help identify targets in recordings. Pick the input driver per workflow and measure again when changing project complexity.

## Recording evidence

```sh
QCUT_POINTER_DEMO=1 QCUT_E2E_SCREEN_VIDEO=cdp bun x playwright test pointer-workflows.e2e.ts --workers=1 --reporter=line --output=output/pointer-demos
QCUT_POINTER_RECORD=1 bun x playwright test pointer-audio-batch.e2e.ts -g "record a named" --workers=1 --reporter=line --output=output/pointer-recording
QCUT_COLOR_AUDIT_DIR="$PWD/output/grade" bun x playwright test color-properties.e2e.ts --workers=1 --reporter=line --output=output/color-test
```

Demo mode adds pauses to show the edits and produces no benchmark data. CDP records the Electron renderer with frame timestamps, including still intervals. It captures no audio. The existing screenshot-based mode remains available with `QCUT_E2E_SCREEN_VIDEO=1`. The separate recording test uses the editor's own `--record` and `--event-track` options. It checks the ordered mix changes, cursor IDs, decoded frame count and recording duration against the event track. The grading test checks the two instantiated export engines and computes SSIM across both five-second videos.
