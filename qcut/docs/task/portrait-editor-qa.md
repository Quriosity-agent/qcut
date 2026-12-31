# Check a portrait edit in QCut

Use a disposable project and a desktop built from the same revision as the CLI.
The commands below run from the directory containing `electron/`. Set `PID` to
the disposable project's ID. Keep the original timeline and media untouched.

## Reproduce the camera cases without personal footage

Install FFmpeg with libx264, AAC and lavfi, and make FFprobe available.
The fixture generator creates a fresh folder under the scratch location.
Use `FFMPEG_PATH` and `FFPROBE_PATH` to select specific executables.

```sh
SCRATCH=${SCRATCH:-${TMPDIR:-/tmp}}
REVIEW=$(node scripts/create-portrait-review-fixtures.mjs "$SCRATCH")
qcli() { bun electron/native-pipeline/cli/cli.ts "$@" --json --flat; }

qcli editor:export:check --input "$REVIEW/upright.mp4" \
  --width 1080 --height 1920 --fps 30 --duration 4 \
  --verify-frames 0.03,1.05 --audio-reference "$REVIEW/guide.wav"
```

This check can run with the desktop closed. Repeat with each file in the table.

| Input | Expected evidence |
| --- | --- |
| `upright.mp4` | 120 frames, a yellow top edge, white top-left marker, magenta bottom edge and one copy of the guide |
| `bad-borders.mp4` | Picture content in the middle and dark bands on both horizontal edges |
| `bad-copy-1024.mp4`, `bad-copy-1440.mp4` | A repeated delay in the reference analysis. At 48 kHz these correspond to 21.33 ms and 30 ms |
| `camera.mp4` | An intentional size and frame rate mismatch against the 1080 × 1920 at 30 fps contract |
| `turned.mp4` | A 180° display matrix. Interpret the markers using that matrix |
| `landscape.mp4` | Landscape source for the clip-level rotation check |

With a 1080 × 1920, 30 fps project open, import the camera files. The CLI
accepts up to 20 items per batch. `--items @items.json` accepts paths containing commas.

```sh
qcli editor:media:batch-import --project-id "$PID" \
  --sources "$REVIEW/camera.mp4,$REVIEW/turned.mp4,$REVIEW/landscape.mp4"
qcli editor:project:info --project-id "$PID"
```

1. Compare `mediaFile.dimensions`, `displayDimensions` and `rotation`. A successful copy can still report `editorReady: false`. Check the library again before retrying an interrupted request. Copies may already be present.
2. Place the camera and turned clips end to end. Export using the **Native CLI** panel choice and then **Standard**. Check the selected engine label in each case. Both files should encode 1080 × 1920 at 30 fps. The second shot must match the preview even if the camera recorded it upside down.
3. On a separate timeline place the landscape file, select cover and apply a clockwise 90° clip rotation. Check all four edges. Restore the original orientation before testing contain or intentional letterboxing.
4. Use one copy of the upright clip to check the audio against the guide. Repeat with the picture track muted and with an independent sound track. Listen at the cut and check the measured stream offsets.

The desktop Native CLI option and `editor:export:start --engine native`
use different code paths. Run the actual panel cases when testing changes to
the desktop selection or its stream-copy fast path.

## Read and edit one part of a timeline

```sh
qcli editor:timeline:export --project-id "$PID" --summary
qcli editor:timeline:export --project-id "$PID" --fields id,startTime,endTime,content
qcli editor:state:snapshot --include playhead,project
```

The reduced response is for inspection. Use the default full export to back up
a timeline. `counts.libraryMedia` counts sources and `counts.timelineMedia`
counts placements. `playhead.contentDuration` is the cut length. The legacy
`duration` and `editRangeDuration` describe the time available for editing.

For a reversible edit, put an array like the following in `edits.json`.
Replace the sample ID with a real clip ID in the active project.

```json
[{"elementId":"clip-id","changes":{"audio":{"volumeDb":-4,"fadeOut":0.25}}}]
```

```sh
qcli editor:timeline:batch-update --project-id "$PID" --updates @edits.json \
  --dry-run > "$REVIEW/plan.json"
REV=$(jq -er .revision "$REVIEW/plan.json")
qcli editor:timeline:batch-update --project-id "$PID" --updates @edits.json \
  --if-revision "$REV"
```

Inspect the proposed values first. A stale revision is refused. Read back the
new values and use one undo to reverse the batch. A revision covers the active
timeline and project frame rate. It cannot detect an external change to a
source file. Full manifest `--dry-run` performs static validation only.
`--if-revision` is limited to atomic, verified, update-only operations.
`--verify` confirms the timeline write. Inspect the exported media separately.

## Compare a preview with a short render

At 30 fps a seek to 1.05 seconds lies in zero-based frame 31. The next frame
starts at 32/30 seconds. Set a title to end there for a boundary test.

```sh
qcli editor:timeline:seek --project-id "$PID" --time 1.05 \
  --wait-ready --timeout-ms 60000 --output "$REVIEW/paused.png"
qcli editor:timeline:seek --project-id "$PID" --frame 32 --output "$REVIEW/next.png"
qcli editor:export:start --project-id "$PID" --engine muxer \
  --output "$REVIEW/window.mp4" --start-time 1 --end-time 3 \
  --reuse-render --profile-path "$REVIEW/profile.json" \
  --qa --verify-frames 0.05,0.066666667 --compare-preview --timeout-ms 60000
```

Range endpoints snap to the nearest project frame. Frame checks use seconds
from the start of the **output file**, selecting the frame containing that time.
For a later check of this file include `--start-time 1` with `editor:export:check`.
Use an active project with matching fps, paused with no layer selected. The
comparison restores the playhead if the requested project is still active.
Inspect the PNGs and fourfold amplified difference maps next to the export.

`--reuse-render` opts into the sequential muxer and a bounded in-memory cache
(192 MiB, five minutes after the most recent write). Reuse requires verifiable
inputs. Some effects require full picture passes before a range can be cut.
The first audio render includes earlier material for fades, ducking, dynamics
and tails. The cache holds the post-mix samples separately from the picture.
Compare cold and warm exports to **different** files, then change one caption,
one audio gain and one media source. Verify both the expected misses and
unaffected streams in the profile and decoded outputs.

## Review sound without encoding video

```sh
qcli editor:export:audio --project-id "$PID" --format wav \
  --start-time 1 --end-time 3 --reuse-render --output "$REVIEW/master.wav"
qcli editor:mix:loudness --project-id "$PID" --engine browser \
  --start-time 1 --end-time 3 --reuse-render
qcli editor:export:check --input "$REVIEW/window.mp4" \
  --audio-reference "$REVIEW/master.wav" --fps 30 --duration 2
```

The WAV is 48 kHz stereo float PCM from the browser master. The destination
must be new. Use `--no-wait` to follow a longer render with `editor:mix:job-status`.
The receipt reports sample count and rendering statistics, including reused
samples. MP3 remains the default for audio export with no WAV destination.
Use native loudness measurement when checking the native export engine.

Clip `audio.repair.dePlosive` accepts `{"enabled":true,"amount":85}`.
It uses a second-order low cut at 156 Hz at this setting. Zero or disabled
bypasses it. This affects bass throughout the selected clip. Split or patch
only the part that needs it. Use track ducking with the dialogue track as
the source, and test in a region where both tracks are audible.

## Interpret the report

- `plannedDuration` comes from the export request. `duration` and the stream
  fields in `artifact` are measurements. Small AAC padding can extend the
  container past the last picture.
- A cut can shorten the last frame. In that case `artifact.averageFps`
  includes the short interval. The inspector uses the regular frame rate
  for `artifact.fps` and frame selection only after checking every packet
  timestamp against the expected grid. Missing, repeated or off-grid
  timestamps leave the average in effect.
- A failed decode or a violated explicit output target fails the command.
  `audit.status: review` asks for human inspection. Fades, photographs and
  intentional borders can trigger those findings.
- Edge and stillness checks use downscaled luma for every frame. Text bounds
  are estimates. Preview comparisons are samples of the paused compositor.
  None of these establishes continuous playback timing.
- Align the guide with file time zero. The waveform check samples up to six
  windows and looks for consistent secondary delays. Silence, repeated tones,
  edits or different mixes can be inconclusive. It cannot establish lip sync
  without a trustworthy reference.
