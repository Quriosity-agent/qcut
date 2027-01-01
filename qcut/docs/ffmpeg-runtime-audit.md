# FFmpeg runtime audit

Census of every FFmpeg, ffprobe, libav and ffmpeg.wasm dependency in the tracked tree, made before the move to FFmpeg 9.1.

- **Baseline:** commit `b298d1e3f6`. All counts and line numbers refer to it, not to a working tree.
- **Tree size:** 18,663 entries: 17,325 text files, 1,333 binary files and 5 submodule links.
- **Method:** reading the source. The census itself ran no build, test or FFmpeg process.

Paths are relative to `qcut/` unless they start with `.github`.

## Migration status

The following changes address the baseline risks in sections 4–6.

- The desktop manifest now pins FFmpeg and FFprobe 9.1 for all four targets. Each release job runs `verify:packaged-ffmpeg` on the unpacked output. The macOS job stages both architectures and verifies arm64 after `afterPack` removes the other architecture.
- Long filter graphs use `-/filter_complex` on the packaged build. Other binaries get a shared version probe only when a graph needs a file. Versions below 7 use `-filter_complex_script`. The five preview and export call sites share this selection.
- Scene detection, screen recording and scene masks use per-output `-fps_mode`. The health check handles the `n` prefix. Draft migration accepts FFprobe 8 and 9. The CapCut comparison harness uses the pinned version.
- Real exports exposed another failure in 9.1. A varying frame size can stop `rotate`, `transpose` or `geq`. Animated video and sticker layers now use a transparent canvas before these filters. The pixel test in `electron/__tests__/animated-scale-canvas-real.test.ts` checks the alpha footprint on every frame.

The CLI paths in section 3, container packages and browser WebAssembly runtime retain their independent version choices. The counts below describe source references and possible launch sites. They do not measure how often a particular binary runs.

## 1. Counts

| Family | Mentions | Launchers | Delegating callers | Test launchers |
| --- | ---: | ---: | ---: | ---: |
| `electron` | 413 | 72 | 21 | 71 |
| `apps/web` | 276 | 4 | 0 | 82 |
| `docs` | 207 | 1 | 0 | 0 |
| `.agents` and `.claude` (skill copies) | 120 | counted once under `resources` | – | – |
| `scripts` | 100 | 31 | 21 | 4 |
| `research` | 67 | 21 | 11 | 3 |
| `resources/default-skills` | 57 | 11 | 4 | 0 |
| `packages` | 34 | 2 | 3 | 3 |
| `apps/transcription` | 2 | 1 | 0 | 0 |
| `.github`, `plugins`, root files | 15 | 0 | 0 | 0 |
| **Total files** | **1,291** | **143** | **60** | **163** |

**Mention** means a text file that contains `ffmpeg`, `ffprobe`, `ffplay` or a libav library name, in any letter case. The 1,291 files split into classes that do not overlap:

| Class | Files |
| --- | ---: |
| Test code | 394 |
| Other source: argument builders, delegating callers, types, UI text, comments | 353 |
| Documentation and prompt text | 282 |
| Launchers | 135 |
| Skill copies, byte-identical to `resources/default-skills` | 114 |
| Config, data and lock files | 13 |

The launcher total is 143 because seven generic runners never use the word, and one manual script sits in `docs`.

Definitions:

- **Launcher:** a non-test file with a process call whose executable is FFmpeg or ffprobe. A generic runner counts when tracked code passes it one of them. The 143 files hold 226 such calls.
- **Delegating caller:** a non-test file that chooses or forwards the executable while another tracked file starts it. Files that only call a helper, such as a probe function, are not counted.
- **Test launcher:** a launcher in test code. Files that only mock the process API are not counted.
- **Not launches:** comments, documentation, prompt text, fixtures, bundled binaries, and processes that are not FFmpeg. For example, `scripts/agent-chat-imarouter-ref2v-e2e.ts:562` has an `ffprobe` line inside a prompt.

No workflow step in `.github` runs FFmpeg. The workflows only select which pinned targets to stage.

## 2. Which binary each launcher uses

| Family | Pinned-first resolver | Own staged or manifest lookup | Name on PATH | Other |
| --- | ---: | ---: | ---: | --- |
| `electron` | 69 | 0 | 3 | |
| `scripts` | 15 | 3 | 12 | 1 uses npm `ffmpeg-static` |
| `research` | 2 | 2 | 13 | 3 hard-code a Homebrew path, 1 needs an explicit path |
| `resources/default-skills` | 0 | 3 | 7 | 1 uses npm `ffprobe-static` |
| `apps/web/scripts` | 1 | 0 | 3 | |
| `packages/jianying-draft-export` | 2 | 0 | 0 | |
| `apps/transcription` | 0 | 1 | 0 | |
| `docs` | 0 | 0 | 1 | |
| **Total (143)** | **89** | **9** | **39** | **6** |

The first column includes files that receive the path from a caller that used the resolver.

| Build | Version | Where it is used |
| --- | --- | --- |
| Pinned native | 8.1.2 | `scripts/ffmpeg-binaries.json` lists four targets with SHA-256: macOS arm64 and x64, Linux x64, Windows x64. A packaged app uses only this build. |
| npm static | `ffmpeg-static` 5.3.0, `ffprobe-static` 3.1.0 | Development fallback when nothing is staged. This `ffmpeg-static` is an FFmpeg 6.0 build. |
| System | unpinned | Last fallback in development. `Dockerfile.cli` and `e2b.Dockerfile` also install the distribution package. |
| ffmpeg.wasm | `@ffmpeg/core` 0.12.10 (5.1.4) | Browser only: one loader (`apps/web/src/lib/ffmpeg/ffmpeg-loader.ts`) and six `exec` calls in `operations.ts` and `ffmpeg-utils-encode.ts`. The native pin does not affect it. |
| Transcription image | the pinned Linux archive | `apps/transcription/transcription.py` installs it, and Whisper then finds it on PATH. |

The resolver is `electron/ffmpeg/paths.ts`. Its order is staged, npm static, system folders, then the bare name. A packaged app stops after the first step and throws an error if the file is missing.

Of the 163 test launchers, 73 name the staged file, 48 call the resolver, 33 use PATH, 6 use npm static and 3 receive a path.

Present, but no launch proven: `@remotion/renderer` (no source imports it), vendor libav libraries (hash lists only), the AICP binary, and Chromium's own media library. OpenCV video capture appears only in `research/jianying-tracking-probe`.

## 3. Launches that are easy to miss

- **Generic runners that never name FFmpeg:** `electron/ffmpeg/audio-measurement-process.ts:30`, `electron/jianying-motion-tracking/process-runner.ts:37`, `electron/jianying-text-runtime/render-process.ts:71`, `electron/jianying-transition/preview-cache-shared.ts:50`, `research/jianying-runtime-probe/bounded-process.ts:28`, `research/local-model-pytorch/face_live_bridge_process.py:53`, and `vo-exec.ts:41` in the `qcut-cityfilm` skill.
- **Renamed process functions:** `decode` in `electron/qcut-independent-filter/paradise-textures.ts:25`, a local `execFileAsync` in `electron/ffmpeg/neural-frame-interpolation.ts:15`, and `globalThis.Bun` in `scripts/capcut-e2e/runtime.ts:70`.
- **Across languages:** shot detection passes the resolved path to Python, which starts FFmpeg in `research/local-model-pytorch/shot_video.py:51` (shipped with the app) or `research/jianying-shot-split-probe/detect_cuts_torch.py:64`.
- **Private fallbacks:** six files wrap the resolver and end at a bare name if its import fails: `clean-audio-runner.ts`, `step-cut.ts`, `cli-handlers-subtitle.ts`, `cli-handlers-translate.ts`, `probe-video.ts` and `claude-media-handler.ts`.
- **Always on PATH in the product CLI:** `electron/native-pipeline/cli/cli-handlers-media.ts:132` and `cli-handlers-system-doctor.ts:75`. The doctor can therefore report a different FFmpeg from the one exports use.

## 4. Risks identified before the upgrade

Items marked † were checked on real binaries by the maintainer, not by this census.

| # | Finding | Evidence | Effect |
| --- | --- | --- | --- |
| 1 | Long filter graphs use `-filter_complex_script` | `electron/ffmpeg/filter-complex-script.ts:102`, used once the arguments pass 16,000 code units | 9.1 rejects the option†, so long exports and previews fail while short ones work. 8.1.2 accepts both spellings†. 6.0 rejects the new one, `-/filter_complex`†. |
| 2 | `-vsync` | `electron/claude/handlers/claude-scene-handler.ts:81`, `electron/screen-recording-handler/transcode-settings.ts:25`, `scripts/model-manager/scene-mask.ts:212` | 9.1 rejects it†. Scene detection and screen-recording conversion fail. `-fps_mode` works on 6.0†, and 16 non-test files already use it. |
| 3 | ffprobe must be major 8 | `packages/jianying-draft-export/src/capcut-8-1-ffprobe.ts:42` | CapCut migration stops on 9.x. The same pattern rejects `n8…`, the form the pinned Windows and Linux builds print. |
| 4 | `8.1.2` written into tools and tests | `scripts/capcut-e2e/` (`runtime.ts:6`, `manifest.ts:455`, `visual-contract.ts:77` and four more files), `electron/__tests__/text-raster-crop-export-real.test.ts:78` | These fail as soon as the pin changes. |
| 5 | Version shown as "unknown" | `electron/ffmpeg/health.ts:50` | Already wrong today for `n`-prefixed builds. |
| 6 | Code that parses FFmpeg's text output | `ebur128` in 9 non-test files, `showinfo` in 2, `signalstats` in 3, plus progress and volume parsers | A wording change gives wrong numbers rather than an error. |
| 7 | Old option names | `-acodec` or `-vcodec` in 10 non-test files, `-vframes` in 3, `-ab` in 2 | No removal is known. Check them on the 9.1 binary. |
| 8 | AAC peak guard tuned on the current encoder | `electron/ffmpeg/audio-true-peak.ts` | Measure again after the change. |

The five callers behind item 1 are `electron/ffmpeg-export-handler.ts:400`, `electron/ffmpeg-export-mode15.ts:401` and `:499`, `electron/ffmpeg-export-word-filter.ts:39`, and `electron/ffmpeg/video-frame-preview.ts:474`.

At the baseline, `.github/workflows/release.yml` ran checks for dependencies, RIFE and AICP but skipped `verify:packaged-ffmpeg`.

## 5. Original recommendations

1. Choose the long-graph option from the selected binary's version. One module fixes all five callers.
2. Replace the three `-vsync` uses with `-fps_mode`.
3. Run `verify:packaged-ffmpeg` in all three release jobs.
4. Accept ffprobe 8 and 9, with or without the `n` prefix, and read expected versions from `ffmpeg-binaries.json` instead of literals.
5. Send the two PATH-only CLI commands and the six private fallbacks through `electron/ffmpeg/paths.ts`.
6. Install the pinned build in the container images.
7. Treat ffmpeg.wasm as a separate upgrade.

## 6. Regression test plan

| Area | Test |
| --- | --- |
| Long graphs | Versions 6.0, 7.0, 8.1.2 and 9.1 each give the right option. Short graphs start no extra process. A long graph renders with both the staged and the `ffmpeg-static` binary. |
| Removed options | Scene detection and screen-recording arguments contain `-fps_mode` and not `-vsync`. A source scan rejects options that 9.1 removed. |
| Version parsing | `8.1.2`, `n8.1.2-21-g…`, `9.1` and `n9.1` pass in the health check and the CapCut gate. 7.x and malformed banners fail in the gate. |
| Output parsers | Run `ebur128`, `showinfo`, `signalstats` and `-progress` from the staged binary on a short synthetic clip and compare the parsed numbers. |
| Binary choice | `system doctor` and the media command report the resolver's path. |
| Release | Every release job runs `verify:packaged-ffmpeg`. |

## 7. Limits

- The census shows that a launch exists in code, not that every path was exercised.
- Apart from the items marked †, the 9.1 effects still need the real 9.1 binary.
- Container behaviour is read from the Dockerfiles, not from a running image.
- The five submodules are outside this tree and were not read.
- Test code is recognised by path: `__tests__`, `test`, `e2e`, `fixtures`, `*.test.*`, `*.spec.*`, `*.e2e.*`, `test_*.py` and `*_test.py`.

## 8. Reproduce

Run from the repository root.

```bash
BASE=b298d1e3f6
WORDS='ffmpeg|ffprobe|ffplay|libav(codec|format|util|filter|device)|libsw(scale|resample)|libpostproc'
git ls-tree -r "$BASE" | wc -l                      # 18663
git grep -I -l -i -E "$WORDS" "$BASE" | wc -l       # 1291 text files
git grep -l -i -E "$WORDS" "$BASE" | wc -l          # 1294, with 3 binary .wasm files
git grep -n -E -e '"-(vsync|filter_complex_script)"' "$BASE" -- ':!*/__tests__/*' ':!*/test/*' ':!*.md'   # 4 lines
git grep -n 'verify:packaged-ffmpeg' "$BASE" -- .github | wc -l   # 0
```

This search finds 138 files that have both a process API and an FFmpeg word. Of those, 129 are launchers and 9 start something else. The other 14 launchers are generic runners, shell scripts and the two Python or Bun cases that the search cannot see, so 129 + 14 = 143.

```bash
git grep -I -l -i --all-match -E \
  -e 'child_process|Bun\.spawn|subprocess|execa' -e 'ffmpeg|ffprobe' "$BASE" -- \
  '*.ts' '*.tsx' '*.js' '*.mjs' '*.cjs' '*.py' \
  ':!qcut/.agents' ':!qcut/.claude' ':!qcut/docs' ':!*/__tests__/*' ':!*/test/*' \
  ':!*.test.*' ':!*.spec.*' ':!*.e2e.*' ':!*/test_*.py' ':!*_test.py' | wc -l   # 138
```

This script checks the lists in the appendix. Every file must exist at the baseline, and every cited line must hold a process call.

```bash
python3 - <<'PY'
import re, subprocess
BASE = "b298d1e3f6"
CALL = re.compile(r"spawn|exec|run\(|Popen|check_output|subprocess|command|decode\(|ff(mpeg|probe)", re.I)
note = open("qcut/docs/ffmpeg-runtime-audit.md", encoding="utf-8").read()
git = subprocess.Popen(["git", "cat-file", "--batch"], stdin=subprocess.PIPE, stdout=subprocess.PIPE)

def read(path):
    git.stdin.write(f"{BASE}:{path}\n".encode()); git.stdin.flush()
    head = git.stdout.readline().split()
    return None if head[-1] == b"missing" else git.stdout.read(int(head[2]) + 1).decode("utf-8", "replace").splitlines()

for tag in ("launchers", "delegating", "test-launchers"):
    folder, files, calls, bad = "", 0, 0, []
    for row in re.search(rf"```text {tag}\n(.*?)```", note, re.S).group(1).splitlines():
        if not row.startswith(" "):
            folder = "qcut/" + row
            continue
        for item in row.split():
            name, _, cited = item.partition(":")
            lines, numbers = read(folder + name), [int(n) for n in cited.split(",") if n]
            files, calls = files + 1, calls + len(numbers)
            if lines is None or any(not CALL.search(lines[n - 1]) for n in numbers):
                bad.append(folder + name)
    print(tag, files, "files", calls, "calls", "problems:", bad)
PY
# launchers 143 files 226 calls problems: []
# delegating 60 files 0 calls problems: []
# test-launchers 163 files 0 calls problems: []
```

## Appendix: exact file lists

Paths are relative to `qcut/`. Each indented name belongs to the folder line above it. Numbers are the lines of the process calls.

<details><summary>Launchers (143 files)</summary>

```text launchers
apps/transcription/
  transcription.py:33
apps/web/scripts/
  generate-audio-cdn-tracks.ts:74  generate-builtin-audio.ts:182  generate-filter-previews.ts:107
  import-freesound-cc0.ts:177,208
docs/task/daytona-supabase-agent/maas-seedance/scripts/
  maas-seedance-smoke.sh:332
electron/
  ffmpeg-export-handler.ts:405  ffmpeg-export-mode15.ts:207,406,505  ffmpeg-export-word-filter.ts:41
  ffmpeg-utility-handlers.ts:72,155,226,333  video-search-handler.ts:109
electron/claude/handlers/
  claude-beats-handler.ts:488  claude-media-handler.ts:670  claude-media-probe.ts:168
  claude-scene-handler.ts:74,186  claude-transcribe-handler.ts:90,157  claude-vision-handler.ts:58
electron/claude/handlers/claude-export-handler/
  cursor-composite.ts:114,393,408  export-engine.ts:988  export-loudness.ts:42
  export-picture-check.ts:33  gif-convert.ts:99  joined-picture.ts:63
  source-color.ts:153
electron/ffmpeg/
  alpha-playback-proxy.ts:107  audio-measurement-process.ts:30  audio-waveform.ts:272
  deflicker-video.ts:33,138  health.ts:26  neural-frame-interpolation.ts:15
  paths.ts:112  probe.ts:55,167,241,439,528  short-final-frame.ts:27
  video-alpha-probe.ts:27  video-frame-preview.ts:478  video-preview-proxy.ts:348
electron/hyperframes/
  renderer.ts:189
electron/jianying-basic-video-runtime/
  process-pipeline.ts:163,186  video-input.ts:69
electron/jianying-effect/
  render.ts:67
electron/jianying-motion-tracking/
  process-runner.ts:37
electron/jianying-person-cutout/
  model-router.ts:99  runtime.ts:572,795,948,975
electron/jianying-shot-split/
  process-pipeline.ts:159  video-input.ts:96
electron/jianying-text-runtime/
  render-process.ts:71
electron/jianying-transition/
  preview-cache-shared.ts:50
electron/main-ipc/
  file-io-handlers.ts:113
electron/native-pipeline/autoclip/
  clean-audio-runner.ts:338,477,571
electron/native-pipeline/autoclip/steps/
  step-cut.ts:102,122
electron/native-pipeline/character-consistency/
  frame-extractor.ts:71,145
electron/native-pipeline/cli/
  cli-handlers-media.ts:131  cli-handlers-person-cutout.ts:155,208  cli-handlers-portrait-filter.ts:58,72
  cli-handlers-stickers.ts:90,143  cli-handlers-subtitle.ts:286,338,396  cli-handlers-system-doctor.ts:45
  cli-handlers-translate.ts:81,113
electron/native-pipeline/compose/
  compose-ffmpeg.ts:35  compose-resolver.ts:114
electron/native-pipeline/container/
  smoke.sh:23
electron/native-pipeline/editor/
  editor-export-verification.ts:71,98
electron/native-pipeline/editor/export-audit/
  audio-reference.ts:11  decode.ts:53  preview.ts:28
electron/native-pipeline/editorial/
  media-process.ts:123,243,265,562  video-split.ts:123,185
electron/native-pipeline/filters/
  filter-lab-lut.ts:490  filter-lab-media.ts:53,97  filter-lab-tiled-lut.ts:389
  filter-lab-verification.ts:95,170
electron/native-pipeline/subtitle/
  probe-video.ts:46
electron/native-pipeline/transitions/
  transition-media.ts:38
electron/native-pipeline/vimax/adapters/
  video-adapter.ts:607
electron/qcut-audio-runtime/
  process.ts:348
electron/qcut-independent-filter/
  paradise-textures.ts:25
electron/screen-recording-handler/
  transcoder.ts:30
electron/video-search/
  video-chunker.ts:98
packages/jianying-draft-export/src/
  capcut-8-1-ffprobe.ts:28  writer.ts:511
research/independent-transitions/
  ae_video.py:22,219  ae_video_clock.py:133
research/jianying-basic-video-probe/
  build-real-video-comparison.ts:130  measure-real-video-matrix.ts:351
research/jianying-runtime-probe/
  bounded-process.ts:28  render-transition-video.sh:46,96,100,116,124,125  transition-parity-media.ts:77
  verify-cli-catalog.ts:118
research/jianying-shot-split-probe/
  detect-cuts.sh:17  detect_cuts_torch.py:64
research/local-model-pytorch/
  bandou_phase5_verify.py:60  face_live_bridge_process.py:53  face_temporal_video_fixture.py:99,222
  matting_cpu_media.py:33  media_verify.py:22  pipeline_e2e_media.py:13
  pipeline_e2e_stress.py:65  pipeline_e2e_suite.py:50,91  shot_video.py:51
  tflite_verify.py:36  vision_batch_export.py:123
resources/default-skills/qcut-toolkit/jianying-audio-reference/scripts/
  audio-cache-files.ts:134  cache_probe.py:109
resources/default-skills/qcut-toolkit/jianying-transition-reference/scripts/
  image-difference.ts:112
resources/default-skills/qcut-toolkit/qcut-cityfilm/scripts/
  analyze.ts:102  mix.ts:144  vo-exec.ts:41
resources/default-skills/qcut-toolkit/qcut-vlog/scripts/
  preflight.ts:23  runtime.ts:206
resources/default-skills/qcut-toolkit/videocut/subtitles/scripts/
  subtitle_server.js:110,116,176,182,218
resources/default-skills/qcut-toolkit/videocut/talk-edit/scripts/
  cut_video.sh:28,128,138  review_server.js:87,94,237,279,289,377,381,414,426
scripts/
  analyze-beauty-timeline-audio-alignment.py:31,38,68  analyze-beauty-timeline-video.py:36,90,296  benchmark-independent-metal.ts:69,119,387,419
  body-coreml-editor-report.py:124  body-video-close-report.py:120  body-video-operation-report.py:44
  build-filter-colour-prior.ts:43  build-local-sound-effects-lab-manifest.ts:205  combine-e2e-videos.ts:345
  compare-body-timeline-evidence.py:52  compare-portrait-skin-exports.py:68  create-portrait-review-fixtures.mjs:16,72,84
  editor-real-batch-evidence.ts:85  ffmpeg-verify.ts:23  generate-qcut-motion-stickers.ts:142
  hyperframes-render-smoke.ts:164  jianying-effect-reference-batch.cjs:280  qa-sound-effects-lab-audio.ts:106
  verify-independent-filter.ts:39,161,210,231  verify-independent-graph-video.ts:40,107  verify-independent-graph.ts:37,60
  verify-independent-lut-batch.ts:251,279
scripts/capcut-e2e/
  gui-visual-ffmpeg.ts:18,31,50  runtime.ts:70
scripts/jianying-filter-parity/
  dual-lut-evidence.ts:135,228,261  hybrid-motion-fixture.ts:19,62  real-video-sequence.ts:92,135
  run-multi-pass.ts:117,156,207  run-native-single-lut.ts:178,202,245  run.ts:98
scripts/model-manager/
  scene-mask.ts:93
```

</details>

<details><summary>Delegating callers (60 files)</summary>

```text delegating
electron/claude/handlers/claude-export-handler/
  export-audio-limiter.ts
electron/ffmpeg/
  audio-true-peak.ts
electron/jianying-basic-video-runtime/
  runtime.ts
electron/jianying-draft/
  jianying-draft-export-handler.ts
electron/jianying-effect/
  preview-cache.ts
electron/jianying-motion-tracking/
  runtime.ts  video-input.ts
electron/jianying-shot-split/
  onnx-engine.ts  runtime.ts  torch-engine.ts
electron/jianying-text-runtime/
  preview-video.ts  render.ts
electron/jianying-transition/
  preview-cache.ts  render.ts  timeline-preview-cache.ts
electron/native-pipeline/editor/
  editor-handlers-jianying-transition.ts  editor-replace-media-loudness.ts
electron/native-pipeline/transitions/
  independent-render.ts  independent-runtime.ts  independent-stream.ts
  independent-timeline.ts
packages/jianying-draft-export/src/
  capcut-8-1-migration-session.ts  capcut-8-1-migration-writer.ts  export-session.ts
research/jianying-runtime-probe/
  text-parity-foreground.ts  text-parity-matrix.ts  text-parity-media.ts
  text-parity-render.ts  transition-parity-matrix.ts  transition-parity-render.ts
research/jianying-tracking-probe/
  run-private-runtime-acceptance.ts  track-motion.ts
research/local-model-pytorch/
  face_live_video_probe.py  shot_onnx.py  shot_onnx_e2e.py
resources/default-skills/qcut-toolkit/jianying-transition-reference/scripts/
  inspect-transition.ts  transition-parity.ts
resources/default-skills/qcut-toolkit/qcut-cityfilm/scripts/
  vo.ts
resources/default-skills/qcut-toolkit/qcut-vlog/scripts/
  main.ts
scripts/
  editor-real-batch-export.ts  stage-ffmpeg-binaries.ts  verify-packaged-ffmpeg.ts
scripts/capcut-e2e/
  audio-comparison.ts  audio-tone-evidence.ts  frame-comparison.ts
  generate-bundles.ts  generate.ts  gui-visual-capture-manifest.ts
  gui-visual-export-probe.ts  gui-visual-extraction.ts  gui-visual-lut-mask-verification.ts
  preview-frame-comparison.ts  sticker-evidence.ts  visual-dissolve.ts
  visual-ffmpeg.ts  visual-observed-oracles.ts  visual-oracle.ts
scripts/jianying-filter-parity/
  run-native-dual-lut.ts
scripts/jianying-parity/
  build-case.ts  compare.ts
```

</details>

<details><summary>Test launchers (163 files)</summary>

```text test-launchers
apps/web/src/test/cli-e2e/suites/
  02-timeline-and-export.sh
apps/web/src/test/e2e/
  add-as-overlay.e2e.ts  adjustment-layer-export-parity.e2e.ts  aspect-ratio-cli.e2e.ts
  aspect-ratio-menu.e2e.ts  audio-preview-playback-benchmark.e2e.ts  beats-mark-snap.e2e.ts
  bilingual-caption-engine-parity.e2e.ts  clip-settings-export-engine.e2e.ts  color-stack-canvas-benchmark.e2e.ts
  editor-api-project-and-volume.e2e.ts  editor-audio-mix.e2e.ts  editor-cli-1114.e2e.ts
  editor-cli-1117.e2e.ts  editor-cli-agent-workflow.e2e.ts  editor-cli-filter-batch.e2e.ts
  editor-cli-mix-save.e2e.ts  editor-cli-replace-clip.e2e.ts  editor-cli-trailer-2701.e2e.ts
  editor-cli-trimmed-clip-lengths.e2e.ts  editor-colors.e2e.ts  editor-mix-stems-level.e2e.ts
  editor-mixer-ui.e2e.ts  effects-frame-logging-export.e2e.ts  film-caption-style-engine-parity.e2e.ts
  jianying-manual-body.e2e.ts  main-track-clip-audio-export.e2e.ts  main-track-cut-sync.e2e.ts
  media-basic-parity.e2e.ts  media-lab-real-person.e2e.ts  media-lab-real-video-matrix.e2e.ts
  mix-dynamics-engine-parity.e2e.ts  mixed-color-sources-export.e2e.ts  mono-source-level-export.e2e.ts
  off-frame-cuts-export.e2e.ts  onnx-shot-split.e2e.ts  open-with-media.e2e.ts
  overlay-sticker-render-benchmark.e2e.ts  portrait-independent-body-composite.e2e.ts  portrait-independent-slim-zoom.e2e.ts
  portrait-independent-smartbody.e2e.ts  portrait-independent-stretch.e2e.ts  portrait-independent-timeline.e2e.ts
  portrait-source-preroll.e2e.ts  replace-media-closed-reads.e2e.ts  review-collaboration.e2e.ts
  speed-change.e2e.ts  text-caption-engine-parity.e2e.ts  timeline-apply-large-manifest.e2e.ts
  transition-window-frames.e2e.ts  transparent-overlay-export.e2e.ts
apps/web/src/test/e2e/helpers/
  audio-export-benchmark.ts  audio-fidelity-evidence.ts  audio-sync-evidence.ts
  body-image-evidence.ts  body-playback-synthetic-audio.ts  cli-export-benchmark.ts
  color-export-parity.ts  color-space-evidence.ts  desktop-export-evidence.ts
  effects-export-benchmark.ts  electron-helpers.ts  electron-screencast.ts
  export-benchmark.ts  exported-sticker-video-evidence.ts  high-fps-preview-benchmark.ts
  independent-body-video-helpers.ts  jianying-filter-lab-video-evidence.ts  planar-tracking-export-evidence.ts
  planar-tracking-video-fixture.ts  portrait-reference-export.ts  portrait-source-preroll-evidence.ts
  preview-playback-benchmark.ts  sequential-decode-evidence.ts  stabilization-export-evidence.ts
  stacked-audio-export-fidelity.ts  sticker-export-benchmark.ts  sticker-lab-desktop-fixture.ts
  sticker-lab-real-video-evidence.ts  transition-export-evidence.ts
apps/web/src/test/e2e/helpers/__tests__/
  electron-screencast.test.ts
apps/web/src/test/lib-tests/
  ffmpeg-health-check.test.ts
electron/__tests__/
  advanced-transition-export-real.test.ts  alpha-playback-proxy.test.ts  ass-alpha-composition-real.test.ts
  ass-fonts-dir.test.ts  audio-export-real.test.ts  audio-limiter-timing-real.test.ts
  audio-mix-determinism-real.test.ts  audio-mix-graph-real.test.ts  audio-plosive-real.test.ts
  audio-waveform-real.test.ts  caption-background-real.test.ts  caption-wrapped-stacking-real.test.ts
  claude-export-adjustment-layer-real.test.ts  claude-export-concat-timing-real.test.ts  claude-export-gap-segments-real.test.ts
  claude-export-independent-transitions.test.ts  claude-export-picture-check.test.ts  claude-export-picture-window-real.test.ts
  claude-export-range-real.test.ts  claude-export-sticker-overlay-real.test.ts  color-export-real.test.ts
  color-filter-brightness-real.test.ts  color-management-filter.test.ts  compose-sticker-placement.test.ts
  compose-volume-keyframes.test.ts  deflicker-video-native.test.ts  drawtext-colors-real.test.ts
  editor-export-audit-real.test.ts  editor-replace-media-loudness.test.ts  export-audio-enforcement.test.ts
  export-audio-limiter-real.test.ts  export-audio-peak-real.test.ts  export-loudness.test.ts
  export-segment-audio-drift-real.test.ts  export-segment-encode-real.test.ts  export-segment-in-point-real.test.ts
  export-segment-interpolation-real.test.ts  export-text-parity-real.test.ts  ffmpeg-normalize-color-real.test.ts
  filter-library-parity-real.test.ts  headless-record-smoke.e2e.test.ts  independent-transition-catalog.test.ts
  independent-transition-proxy.test.ts  independent-transition-stream.test.ts  jianying-portrait-acceptance-fixture.ts
  jianying-portrait-session-native.ts  jianying-text-premultiplied-alpha.test.ts  jianying-text-real-e2e-helpers.ts
  jianying-transition-frames-real.test.ts  media-overlay-adjustment-real.test.ts  media-overlay-pass-real.test.ts
  native-subtitle-colors-real.test.ts  neural-frame-interpolation.integration.test.ts  portrait-transition-export-audit.test.ts
  qcut-audio-runtime-real.test.ts  segment-crop-flip-real.test.ts  segment-opacity-keyframes-real.test.ts
  source-color-real.test.ts  stage2-integration.test.ts  static-grade-mask.test.ts
  stereo-source-real.test.ts  sticker-export-real.test.ts  text-ass-export-real.test.ts
  text-raster-crop-export-real.test.ts  text-visual-audit-real.test.ts  video-alpha-decoders.test.ts
  video-composition-frame-preview-real.test.ts  video-frame-preview-real.test.ts  video-preview-proxy-real.test.ts
  video-transform-export-real.test.ts  visual-layer-export-real.test.ts
packages/jianying-draft-export/src/__tests__/
  capcut-8-1-migration-installer.test.ts  capcut-8-1-migration-writer.test.ts  writer.test.ts
research/independent-transitions/
  test_ae_graph.py  test_ae_media.py  test_cli.py
scripts/__tests__/
  test_beauty_timeline_audio_alignment.py  test_beauty_timeline_video.py  test_body_timeline_evidence.py
  test_body_video_close_report.py
```

</details>
