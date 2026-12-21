# Virtual pointer workflows in Electron

Use Playwright locators for ordinary text and numeric edits. For a series of clicks on stable, visible controls, the background pointer API can reduce latency. Named cursors keep independent positions. The editor still dispatches mouse and keyboard input in order within each window. A swarm only moves the visual cursors.

## Choosing an input path

A local run on an Apple M4 Pro with macOS 27.2.1 used one isolated Electron worker. Each driver performed a warm-up followed by 10 measured rounds in rotating order. Times below are median milliseconds for edits, assertions and restoration within a prepared project. Startup, importing, recording, cursor cleanup and export are outside the timer. These measurements cover short tasks on the supplied fixtures.

| Task | Playwright | Single | Named | Fast single | Fast named |
| --- | ---: | ---: | ---: | ---: | ---: |
| Mute two tracks, solo a third, then restore all three | 325 | 977 | 606 | 246 | 251 |
| Edit temperature and saturation, verify grayscale pixels, reset | 325 | 819 | 640 | 449 | 460 |
| Edit and bold an SRT cue, check its neighbor and restore | 229 | 868 | 626 | 380 | 375 |

Fast clicks set both movement and hold to zero. Playwright uses locator fill and Tab. The virtual input path focuses the target, selects all, inserts the string and presses Tab through the editor API. Their keyboard costs differ. Use the faster single or named path for repeated audio clicks and keep locator fill for field-heavy tests. A few milliseconds between fast single and fast named do not establish a concurrency benefit.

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

## Recording evidence

```sh
QCUT_POINTER_DEMO=1 QCUT_E2E_SCREEN_VIDEO=cdp bun x playwright test pointer-workflows.e2e.ts --workers=1 --reporter=line --output=output/pointer-demos
QCUT_POINTER_RECORD=1 bun x playwright test pointer-audio-batch.e2e.ts -g "record a named" --workers=1 --reporter=line --output=output/pointer-recording
QCUT_COLOR_AUDIT_DIR="$PWD/output/grade" bun x playwright test color-properties.e2e.ts --workers=1 --reporter=line --output=output/color-test
```

Demo mode adds pauses to show the edits and produces no benchmark data. CDP records the Electron renderer with frame timestamps, including still intervals. It captures no audio. The existing screenshot-based mode remains available with `QCUT_E2E_SCREEN_VIDEO=1`. The separate recording test uses the editor's own `--record` and `--event-track` options. It checks the ordered mix changes, cursor IDs, decoded frame count and recording duration against the event track. The grading test checks the two instantiated export engines and computes SSIM across both five-second videos.
