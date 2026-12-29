# Independent effects

## Find and render an effect from the CLI

Use a QCut CLI build that lists `render-independent` under `qcut effect-lab --help`. The [CLI examples](../../.agents/skills/native-cli/references/reference-labs-compose.md#independent-effects-for-agents) also cover extra inputs and a persistent session.

```sh
qcut effect-lab list-independent --catalog-only --json
qcut effect-lab list-independent --query '迷茫' --supported-only --json
qcut effect-lab render-independent --effect 7395461451542007080 --input portrait.png --fps 4 --duration 2 --output sample.mp4 --json
```

The first command reads the built-in catalog. It returns `availabilityChecked: false` and null availability fields. The second checks matching materials, runtime files and host capabilities. To diagnose an empty supported result, remove `--supported-only` and inspect `unsupportedReason`. Keep effect IDs as strings, especially when multiple packages share a name. The renderer uses the selected local revision and never switches to the native comparator.

Check the returned backend, frame counts and output path. Compare decoded frames with the source. An effect may render a valid video with no visible change if a required gesture, body or face never appears.

## Multi-input effect replay

The independent editor supports the 14 revisions in [multi-input-presets.ts](../../electron/qcut-independent-effect/multi-input-presets.ts). It requires the QCut macOS GL helper and matching local effect packages. Discovery verifies the composition, image, shader and overlay files against [the asset manifest](../../electron/qcut-independent-effect/multi-input-assets.ts). The material packages and media remain local.

## Use a template in the editor

1. Put several images or video clips on the main media track. Clear the clip selection and move the playhead to the start of the effect.
2. Open the independent effect library and apply a template such as **立方向下**. Keep its effect region above the source track. Selecting a clip instead binds that clip to every input.
3. Scrub through the region, change the speed or source offsets, then export through the canvas renderer. Both paths use the same [timeline scheduler](../../apps/web/src/lib/export/independent-template-inputs.ts) before the effect frames cross the desktop bridge.

The selected source is the lowest visible, unmuted media track below the region. The scheduler orders clips by time and divides overlaps at the midpoint. It preserves gaps as transparent inputs. Extra tracks remain part of the base composition.

| Input mode | Templates | Source selection |
| --- | --- | --- |
| Offset | 多屏球形, 回忆检索, 日历流逝, 3D旋转, 星际穿越, 切牌, 环形切换, 新年信封, 挂历翻页 | The first input follows the edit. Each additional slider selects a fraction of the last clip’s timeline end. |
| Once | 回忆拍立得, 立方向下, 圆角翻面, 循环翻页 | Divide visible clip durations into slots in clip order and hold each final sample. |
| Loop | 悬空展示 | Repeat each assigned source interval independently. |

回忆拍立得 also selects a frame image by aspect ratio and plays a 2.5-second video overlay at its own rate. Moving the animation speed slider does not retime this overlay. The renderer limits additional input planes to 256 MiB per request. For example, ten RGBA8 inputs fit at 1080p and exceed this limit at 4K.

## Research tools

Run from the QCut package root with its Bun dependencies installed. The scheduling probe covers all 14 revisions. Its standalone CPU and GPU frame replay modes exercise **立方向下**.

## Check the schedule

Save this example as `timeline.json`. Times are microseconds. Each of the four image clips supplies one texture. The background is provided separately.

```json
{
  "effect": {
    "effectId": "7649657765509467416",
    "packageHash": "04d15382afc1126d6d30d8e95aa50a6f",
    "instance": 4, "seqIn": 0, "seqOut": 4000000, "layer": 1,
    "controls": { "effects_adjust_speed": 0.5 }
  },
  "clips": [
    { "id": "a", "kind": "image", "layer": 0, "seqIn": 0, "seqOut": 1000000, "trimIn": 0, "trimOut": 1000000 },
    { "id": "b", "kind": "image", "layer": 0, "seqIn": 1000000, "seqOut": 2000000, "trimIn": 0, "trimOut": 1000000 },
    { "id": "c", "kind": "image", "layer": 0, "seqIn": 2000000, "seqOut": 3000000, "trimIn": 0, "trimOut": 1000000 },
    { "id": "d", "kind": "image", "layer": 0, "seqIn": 3000000, "seqOut": 4000000, "trimIn": 0, "trimOut": 1000000 }
  ],
  "timeUs": 0,
  "frameRate": 24,
  "output": { "width": 320, "height": 180 },
  "textures": [
    { "width": 320, "height": 180 }, { "width": 320, "height": 180 },
    { "width": 320, "height": 180 }, { "width": 320, "height": 180 }
  ]
}
```

```sh
bun research/independent-effects/template-probe.ts timeline.json
```

Inspect `slots` for all input spans, `inputs` for the selection at `timeUs`, and `hiddenIds` for suppressed main-track media. An offset template can return a null input during a gap. The hold and repeat modes describe how the caller should decode media. Decode and trim each slot before replay. The probe does not open editor projects or decode compressed video.

## Render the cube

Use the matching local template's unmodified `data.json`. Each input file contains top-down premultiplied RGBA8 pixels without padding. The positional order follows physical texture bindings in the template's slots array. The layer names in this package have a different order.

```sh
bun research/independent-effects/template-probe.ts timeline.json data.json base.rgba a.rgba b.rgba c.rgba d.rgba > frame.rgba
bun research/independent-effects/template-probe.ts --stream timeline.json data.json base-video.rgba a-video.rgba b-video.rgba c-video.rgba d-video.rgba > sequence.rgba
```

The first invocation consumes exactly one frame per file and uses the CPU reference. The second uses the QCut GL helper on macOS. A source checkout needs the Xcode command line tools to build it. Use five regular files with equal frame counts, starting at `timeUs`. The last timestamp must precede the end of the effect. At the example resolution each output frame occupies 230,400 bytes. To view a stream, run `ffplay -f rawvideo -pixel_format rgba -video_size 320x180 -framerate 24 sequence.rgba`. Check the command exit code before using its output.

## Native comparison

Only the separate native reference probe needs the compatible native runtime. For a local `effect-video` run, set both `JY_EFFECT_SLOT_COUNT` (1–10) and `JY_EFFECT_SLOT_RGBA` (a regular file). Interleave each active frame's slot textures in ascending index order in this file, with the same dimensions as the base video. Exclude the base and any preroll frames. Omit both variables for ordinary single-input probes. Compare raw frames before encoding, including the first frame, slot changes and the loop boundary.

## Running vision effects

These effects use local effect materials, the QCut macOS GL helper and the independent beauty Python runtime. The frame limit is 2,073,600 pixels with neither edge over 4,096. Both 1920×1080 and 1080×1920 fit.

| Effect | Managed resources | Stateful behavior |
| --- | --- | --- |
| 瞬间模糊 | Portrait model | One classification pass and a 30 Hz jitter track |
| 妖气 | Portrait model | Foreground mask, noise texture and three history surfaces |
| 敲打, 憔悴 | Face detector, alignment models and video policy | First published subject in tracking order |
| 懵 | Face resources and portrait model | Face projection and foreground occlusion |
| RGB描边, 背景拖影 | Portrait model | Outline offsets and foreground protection at 360 px |
| 声波, 漩涡, 火焰环绕 | Portrait model, verified sequences | One 360 px mask, timed overlays and optional distortion |
| 热力光谱 I, 热力光谱 II | Portrait model, thermal ramps | 128 px masks and nine frames of silhouette history |
| [9 still accessories](../../electron/qcut-independent-effect/lumi-face-presets.ts) and [9 animated accessories](../../electron/qcut-independent-effect/lumi-face-animated.ts) | Face resources, matching local textures | Capture on the first frame, then project up to four sprite planes |
| [Six portrait sequences](../../electron/qcut-independent-effect/portrait-sequence-presets.ts) | Portrait model, local image strips and ramps | Preserve the distinction between scaling elapsed time and changing the playback rate |
| [Six portrait layers](../../electron/qcut-independent-effect/portrait-layer-presets.ts) | Portrait model and matching local materials | Composite foreground and background with the preset mask resolution |
| [Ten layered accessories](../../electron/qcut-independent-effect/lumi-face-layers.ts) | Face resources and local images | Evaluate layer opacity, pivot, rotation and image sequence curves |
| [Seven video accessories](../../electron/qcut-independent-effect/lumi-face-videos.ts) | Face resources and pinned split-alpha clips | Keep a decoder clock per effect and composite the decoded color and matte on the projected plane |
| [Six occluded face materials](../../electron/qcut-independent-effect/lumi-face-material-presets.ts) | Face resources, portrait model, local clips and images | Blend behind the live subject, restore its feathered silhouette, then draw the front planes. 来财帽子 keeps its independent background when no face is visible. |
| [Eleven Seek accessories](../../electron/qcut-independent-effect/seek-face-presets.ts) and [two interactions](../../electron/qcut-independent-effect/seek-face-interactions.ts) | Face resources and verified texture sequences | Follow the previous pose, preserve roll, lock the hat side after three ticks or screen-blend eye highlights |
| [Three tracked compositions](../../electron/qcut-independent-effect/seek-face-compositions.ts) | Face resources and verified sequences | 梦境 and 捕梦 grade the frame while following the face. 衰 shares an intro and a 30 Hz loop across two layers. |
| [Three tracked reactions](../../electron/qcut-independent-effect/seek-face-reactions.ts) | Face resources and verified sequences. 气炸了 and 心动 also require the portrait model. | 气炸了 cuts out the subject after rendering the burst. 心动 fades behind a soft silhouette. 打脸 locks the side on the third tick, then holds the last image of each strip separately. |
| [Four split-video effects](../../electron/qcut-independent-effect/portrait-video-presets.ts) | Portrait model, videos, sequences and packaged shader assets | Composite behind and in front of a 128 px detector's subject, preserving each decoder's loop phase |
| [Five animated portrait layers](../../electron/qcut-independent-effect/portrait-lumi-presets.ts) | Portrait model, local shaders, images and clips | Use the 360 px detector, track animation keys and freeze once-only sequences at the final decoded PTS |
| [Tracked pairs](../../electron/qcut-independent-effect/body-pair-presets.ts) | Skeleton, two sequences and an optional portrait matte | 舞者 II uses five detections for scale. 机械环绕 I positions two independently timed rings around a subject. |
| [高光时刻](../../electron/qcut-independent-effect/portrait-rays-presets.ts) | `effect-matte` and the matching animation | Preserve the input aspect ratio when drawing rays along the video silhouette |
| [影分身, 瞬移, 电光灼烧](../../electron/qcut-independent-effect/portrait-afterimage-presets.ts) and [空气流体, 油画模糊](../../electron/qcut-independent-effect/portrait-finish-presets.ts) | `filter-scenes` and local materials | 影分身 and 空气流体 take the subject bounds and the soft mask from the same frame |
| [闪影, 放射幻影](../../electron/qcut-independent-effect/portrait-echo-trail-presets.ts) | `effect-face` and `filter-scenes` | Update the face anchor and retain nine images, rotating the history every other frame |
| [电光眼](../../electron/qcut-independent-effect/eye-electric-presets.ts), [镭射眼 I and II](../../electron/qcut-independent-effect/eye-laser-presets.ts) | `effect-face` and local materials | Track the eyes in capture order. 镭射眼 II uses a repeatable random sequence for the horizontal streak. |

Use Model Manager from the QCut package directory with authorized private model access. Prepare the shared runtime and the groups needed for the selected effect. Face overlays can require the face pack, skeleton overlays use the body pack and occlusion uses the scene pack. Some packages combine them.

```sh
bun scripts/model-manager/cli.ts prepare beauty-runtime
bun scripts/model-manager/cli.ts prepare filter-scenes
bun scripts/model-manager/cli.ts prepare effect-face
bun scripts/model-manager/cli.ts prepare effect-body
bun scripts/model-manager/cli.ts check beauty-runtime --offline
bun scripts/model-manager/cli.ts check filter-scenes --offline
bun scripts/model-manager/cli.ts check effect-face --offline
bun scripts/model-manager/cli.ts check effect-body --offline
```

For 高光时刻, prepare `beauty-runtime` and the separate video mask pack. The [video adapter](../independent-beauty/research/filter_video_matte.py) adjusts four interpolation stages in memory. The cached model keeps its original checksum.

```sh
bun scripts/model-manager/cli.ts prepare effect-matte
bun scripts/model-manager/cli.ts check effect-matte --offline
qcut effect-lab list-independent --query '高光时刻' --supported-only --json
```

The offline check verifies the pack. The CLI availability check also needs the matching local effect package and host runtime. A catalog entry alone only identifies a registered renderer.

The original scene pack provides the segmentation model. For closer matching of portrait clips, the portrait effects can also read an optional, authorized `portrait-v15-fc.f32` file next to `portrait-v15.onnx` in `packs/filter-scenes/v1.0.0`. It is separate from the original pack. The [presence adapter](../independent-beauty/research/filter_portrait_head.py) verifies its 1,032 bytes and SHA-256, then exposes an additional output in memory. A missing file uses segmentation alone. A damaged or linked file fails initialization. The old model stays intact. The filter paths at 192 and 360 retain their original two passes.

For video, send an ordered sequence with a stable sequence ID and a layer index. Rebuild history from the clip start after a seek or a parameter change. In native comparison mode, 敲打, 憔悴 and 懵 wait for the first tracking update. Lumi accessories capture on the first frame. Timeline preview and export both seed on the first frame. 天使环 and 恶魔角 follow up to two subjects in capture order. Other face accessories follow the first published subject.

### Tracked makeup and portrait generators

On macOS, choose **Local Models → Install Tracked Makeup for Effects**. The same installation is available from the QCut package directory with access to the private model releases.

```sh
bun scripts/model-manager/cli.ts prepare effect-makeup
bun scripts/model-manager/cli.ts check effect-makeup --offline
qcut effect-lab list-independent --query '哥特' --supported-only --json
qcut effect-lab render-independent --effect 7399498939415760180 --input dance.mkv --fps 24 --duration 4 --output gothic.mkv --json
```

The install resolves the beauty runtime and nine packs. It covers the two fitting modes, expression tracking, head segmentation and the sticker model used by 掉小珍珠啦. The makeup pack adds one 191,191-byte style classifier. A complete existing `effect-cartoon` installation can also provide that classifier. The worker checks the model before inference. If a dedicated makeup installation is damaged, prepare it again. Use `prepare effect-makeup --offline` when all the required archives are already cached.

| Material or generator | Prepare | What to check |
| --- | --- | --- |
| 哥特, 圣诞树, 雪花眼泪, 狼人, 我太可爱了, 掉小珍珠啦, 氛围大头贴, 日系大头贴 | `effect-makeup` | Observe entry, a second face and a return after tracking loss. Each visible face has its own material selection. |
| Expression stickers | `effect-baoman` | Includes the shared selector and the expression stack. |
| 卡通脸 | `effect-cartoon` | Check both generator variants, profile changes and a face leaving the frame. |
| 变老-美颜 | `effect-aged` | Check the head boundary and the full generated crop. |

For a multi-person check, use a 24 fps clip in which a second face enters, overlaps the first, then leaves the frame.

```sh
qcut effect-lab render-independent --effect 7399498424015473972 --input dance.mkv --fps 24 --duration 4 --output booth.mkv --json
```

日系大头贴 and 氛围大头贴 use the effect SSD detector and a 120 px initialization crop. 熬夜冠军 and 有事吗？ use the Lumi fill tracker. The two trackers can report different face counts for the same input. Compare each effect against its own reference. The five-slot packet preserves the detector's published order through makeup, contour and warping. On 日系大头贴 check that both decorations follow each face, including the second face. On both photo booths the eye contour group stays at the texture corner. Check the eyelids when a face turns and check for leftover decorations on the first frame after tracking loss.

The generator backend defaults to `auto`. On Apple silicon it tries Core ML on the first visible crop and can use CPU inference if initialization fails. For a controlled comparison, set `QCUT_EFFECT_STYLE_BACKEND=cpu` or `QCUT_EFFECT_STYLE_BACKEND=coreml` before launching a new process. Explicit Core ML mode surfaces provider failures. Record cold start separately from later frames.

For comparison, feed the same ordered RGBA frames, adjustment values, timestamps and duration to both renderers. Decode a lossless CLI export before comparing it with editor frames. Measure native agreement separately, including the largest per-frame RGB error and a visual inspection of the difference image. With a silent input, 虹幕穿梭 can be unchanged. Check it again with a nonzero spectrum.

The audited 1,026-entry catalog includes 1,010 independent profiles and 16 remote AI portrait requests. Those requests supply remote parameters and no local render graph. They remain excluded from the independent set. Registered profiles still require matching effect materials and the relevant runtime and model packs.

### Capture and playback details

When checking [portrait tracking](../independent-beauty/research/filter_portrait.py), hold the scene still after the subject returns. The single-pass portrait worker forces a refresh every 14 frames. The two-pass filter consumes the same cycle in seven frames. Test at both 10 and 24 fps and compare the masks at frames 21 and 28, counting from zero. For 影分身 and 空气流体, compare the region as well. Rounding soft alpha to zero at the edge can shift the bounds if the client recomputes them from the mask.

The material renderer projects textured planes through a tracked camera. The occlusion boundary follows the portrait matte. It does not reconstruct per-pixel mesh depth or animate an arbitrary skinned model. A 128 × 176 matte can come from a 360 px short-edge detector. Choose the detector by profile and use the returned matte dimensions for sampling.

The new Seek profiles publish the first capture immediately. Most use the high-resolution detector. 拽酷红眼 instead runs the compact detector on each frame. A reset clears all pose history before the next compatible session borrows the worker. The pool keeps one idle process for up to ten seconds. Cancellation or a failed reset discards it. Empty unmasked frames bypass compositing while the attachment clock still advances.

For the masked reactions, use the 360 px portrait input even when the returned mask is only 128 pixels wide. Check both a face present at the start and one entering later. 心动 retains its initial camera stretch until the first missing capture. For 气炸了, compare output alpha as well as RGB over the translucent flash. For 打脸, play past both strip durations to catch a repeated impact.

Select profiles by effect ID. The two 圣诞帽 packages share a label, with different capture and texture rules. The Seek variant is `7399498731000794403`. Some original scripts, including 大眼睛 and 拼贴风暴, choose a random animation offset on startup. QCut uses a stable timeline origin so repeated playback is reproducible. Record a second native pass before attributing a phase difference to tracking.

### Optional effect face models

The managed beauty runtime provides a general face detector and 160 px initialization. The effect-specific detector is a separate local option. It requires the managed base runtime, its tracking policy and four additional ONNX files. The private `effect-face` group supplies the four ONNX files and the camera table. The conversion steps below are only needed when rebuilding those artifacts from an authorized local capture.

To prepare the four files offline, start with an authorized local capture. Set `FACE_SSD_CAPTURE` to the directory containing the detector's `graph.txt` and `arena.bin`. Set `FACE_ALIGN_CAPTURES` to the parent of the three capture directories named by the first 16 characters of each graph digest in [the alignment converter](export-face-alignment.py). Both converters validate the input digests. Use a Python environment with NumPy and ONNX, and a fresh private staging directory outside this checkout.

```sh
mkdir -p "$FACE_STAGE"
python3 research/independent-effects/export-face-ssd.py \
  --source "$FACE_SSD_CAPTURE" --output "$FACE_STAGE"
python3 research/independent-effects/export-face-alignment.py \
  --source "$FACE_ALIGN_CAPTURES" --output "$FACE_STAGE"
```

Install the four outputs together in the `research` directory of a private runtime copy and point `QCUT_INDEPENDENT_BEAUTY_RUNTIME` at that copy. Restart the effect session. Keep capture data, conversions and calibration outside Git and the application bundle.

| Local file | Purpose |
| --- | --- |
| `effect-face-ssd-v1.onnx` | Six detection heads, score ordering and inclusive face rectangles |
| `effect-face-seed-120.onnx` | Absolute 106-point acquisition in a 120 px crop |
| `effect-face-track-120.onnx` | Residual updates relative to the mean face |
| `effect-face-partial-120.onnx` | Absolute update for faces partly outside the frame |

The worker selects the general tracker when all four files are absent. An incomplete set, linked file or hash mismatch fails initialization. The specialized path uses a two-anchor crop on acquisition and for partial faces. It selects the next head from the last accepted yaw and horizontal and vertical counts of offscreen points. Separate entry and exit thresholds prevent rapid toggling. Lumi detects every frame and starts tracking new faces immediately. Seek retains its scheduled detection cadence.

### Optional 3D face calibration

The default path uses the installed 106-point tracker and a geometric estimate. To evaluate calibrated projection, prepare a separate local copy of the managed beauty runtime and point `QCUT_INDEPENDENT_BEAUTY_RUNTIME` at it. Keep its Python environment, models and policy files together. Set `QCUT_INDEPENDENT_BEAUTY_PYTHON` to that environment's interpreter.

The [offline preparation tool](export-face-camera.py) accepts an authorized reference library via `FACE_REFERENCE_LIBRARY`. It verifies the two table fingerprints from a single supported build and refuses to overwrite an existing calibration. Run it once from the QCut package directory.

```sh
"$QCUT_INDEPENDENT_BEAUTY_PYTHON" research/independent-effects/export-face-camera.py \
  --source "$FACE_REFERENCE_LIBRARY" \
  --output "$QCUT_INDEPENDENT_BEAUTY_RUNTIME/research"
```

Keep the resulting 1,322-byte `effect-face-camera-v1.npz` private and outside the repository. It contains the landmark indices and 3D coordinates used by [the pose solver](../independent-beauty/research/effect_face_camera.py). The renderer never loads the reference library. The optional calibration is separate from the Model Manager download. A malformed or linked calibration fails validation.

The app builds `qcut-effect-camera.dylib` from [the five-point EPnP kernel](../../electron/qcut-independent-effect/face-epnp.c) alongside the GL helper. [The pose binding](../independent-beauty/research/effect_face_epnp.py) loads the application library when calibration is available. Older helpers without this library use OpenCV for acquisition. Both paths use OpenCV for subsequent iterative updates. Use a new session when switching libraries or calibration files.

The solver scales points to a 720 px camera width, initializes with five-point hypotheses over 51 interior landmarks, refits over 51 on the next frame and then follows 11 supports. It clears pose history on loss or a change of subject. The face fitting ONNX with 212 inputs and 442 outputs serves a different geometry pipeline.

Compare the independent tracker and the solver separately. Replaying captured points exercises only the camera. For an end-to-end comparison, feed identical input frames in timestamp order and check activation intervals, RGB error on active frames, peak differences and cold and warm timings. Check first detection, reacquisition and fast turns explicitly. Very similar full-frame means can conceal an offset around one eye or an accessory edge. A sparse timeline and a full-rate sequence can follow different capture histories.

## Vision worker lifecycle

The editor and CLI use the same [vision session](../../electron/qcut-independent-effect/vision-session.ts). The Python scripts ship with QCut. Install the corresponding private model packs separately in Local Models. An explicit editor catalog request can preload a face tracker and a portrait worker before the first frame.

- [Face capture](../../electron/qcut-independent-effect/landmark-pool.ts) enables progress messages for managed entry points that use the same Python frame loop. A preloaded tracker sends `L` after loading its models and before reading its layout. The first image starts with `B`. A style generator can send `C` on the first frame that actually contains a usable crop, which can be much later. Only the cartoon mode may load two generators. `D` precedes the fixed-size binary response, whose bytes are opaque. Reset still uses a single `R` in each direction.
- [Portrait capture](../../electron/qcut-independent-effect/vision-warmup.ts) waits for `QMASKRDY` before sending pixels. After a completed sequence an eight-byte zero header requests a reset. The worker clears tracking, flow history, region bounds and presence hysteresis while retaining the model. Only `QMASKRST` within two seconds permits reuse. Cancellations, incomplete renders and malformed replies discard the worker.
- [Camera skin](../../electron/qcut-independent-effect/portrait-skin-plane.ts) uses the same readiness signal without accepting resets or sharing processes. On the first motion refresh, a synchronous worker sends `QSKINFLT` immediately before loading its floating-point model. This step gets a separate 120-second startup window unless the caller specified a deadline. The refresh still uses the integer mask. The floating-point model takes over on the next prediction. Ordinary filters retain their original byte stream.
- A single idle portrait process can be reused for the same backend, sampling size, runtime and model identities. Active sessions never share it. The ten-second idle window starts at readiness or successful reset. Bootstrap is bounded at 480 seconds. First inference and supported lazy generator starts each have 120 seconds. Steady inference has 30 seconds. Explicit request timeouts still apply.
- For forward playback of 变焦推镜, [the animation clock](../../electron/qcut-independent-effect/portrait-zoom-motion.ts) locks the anchor at authored frame 43. Face and body inference stop after the lock. Segmentation continues on every frame. A new sequence that starts after the lock still captures an anchor.

### Checking worker reuse

1. Render a fixed input sequence with a fresh worker. Record mask bytes, dimensions, orientation and subject bounds.
2. Feed an unrelated portrait and a blank image to a second worker. Close the sequence normally and immediately submit the original input through the same backend and sampling size. Compare every output field with the fresh run. Measure startup separately from subsequent frames.
3. Repeat with a cancelled read and with a different model identity. Both require a fresh worker. For the editor and CLI comparison, hash decoded RGBA frames at matching timestamps and controls. Validate the native reference separately using matching source hashes.

Run the worker protocol tests from the QCut package root.

```sh
bunx vitest run --maxWorkers=1 \
  electron/__tests__/qcut-independent-effect-{landmark-progress,landmark-pool,mask-protocol,vision-warmup,vision}.test.ts
(
  cd research/independent-beauty/research
  "$QCUT_INDEPENDENT_BEAUTY_PYTHON" -B -s -m unittest discover -s tests -p 'test_effect_*.py'
  "$QCUT_INDEPENDENT_BEAUTY_PYTHON" -B -s -m unittest discover -s tests -p 'test_filter_*.py'
)
```

Set `QCUT_TEST_VIDEO_MATTE_PACK` and `QCUT_FILTER_V50_ROOT` to the installed pack directories to include both local model checks.

## Measuring playback

Use the same source, timestamps, controls and slot order for each renderer. Record the first draw separately. Compare the raw RGB channels before encoding, keep alpha errors separate, and inspect high-error frames. Report the full frame rate separately from subsampled runs. Subsampling can change both tracking and temporal effects.

The [texture router](../../electron/qcut-independent-effect/template-textures.ts) reuses byte-identical input planes. It retains snapshots only when all template slots together fit in 96 MiB. Include distinct moving inputs as well as repeated frames when measuring it. The editor accounts for live workers and retained planes separately.
