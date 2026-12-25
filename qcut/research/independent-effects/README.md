# Multi-input effect replay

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

## Running the 30 vision effects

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

Use Model Manager to prepare the independent beauty runtime and scene masks. For a checkout with private model access, run these commands from the QCut package directory.

```sh
bun scripts/model-manager/cli.ts prepare beauty-runtime
bun scripts/model-manager/cli.ts prepare filter-scenes
bun scripts/model-manager/cli.ts check filter-scenes --offline
```

The original scene pack provides the segmentation model. For closer matching of portrait clips, the nine portrait effects can also read an optional, authorized `portrait-v15-fc.f32` file next to `portrait-v15.onnx` in `packs/filter-scenes/v1.0.0`. It is separate from the original pack. The [presence adapter](../independent-beauty/research/filter_portrait_head.py) verifies its 1,032 bytes and SHA-256, then exposes an additional output in memory. A missing file uses segmentation alone. A damaged or linked file fails initialization. The old model stays intact. The filter paths at 192 and 360 retain their original two passes.

For video, send an ordered sequence with a stable sequence ID and a layer index. Rebuild history from the clip start after a seek or a parameter change. In native comparison mode, 敲打, 憔悴 and 懵 wait for the first tracking update. Lumi accessories capture on the first frame. Timeline preview and export both seed on the first frame. Additional faces are tracked but only the first published subject receives the overlay.

### Optional 3D face calibration

The default path uses the installed 106-point tracker and a geometric estimate. To evaluate calibrated projection, prepare a separate local copy of the managed beauty runtime and point `QCUT_INDEPENDENT_BEAUTY_RUNTIME` at it. Keep its Python environment, models and policy files together. Set `QCUT_INDEPENDENT_BEAUTY_PYTHON` to that environment's interpreter.

The [offline preparation tool](export-face-camera.py) accepts an authorized reference library via `FACE_REFERENCE_LIBRARY`. It verifies the two table fingerprints from a single supported build and refuses to overwrite an existing calibration. Run it once from the QCut package directory.

```sh
"$QCUT_INDEPENDENT_BEAUTY_PYTHON" research/independent-effects/export-face-camera.py \
  --source "$FACE_REFERENCE_LIBRARY" \
  --output "$QCUT_INDEPENDENT_BEAUTY_RUNTIME/research"
```

Keep the resulting 1,322-byte `effect-face-camera-v1.npz` private and outside the repository. It contains the landmark indices and 3D coordinates used by [the pose solver](../independent-beauty/research/effect_face_camera.py). The renderer never loads the reference library. The optional calibration is separate from the Model Manager download. A malformed or linked calibration fails validation.

The solver scales points to a 720 px camera width, initializes with five-point hypotheses over 51 interior landmarks, refits over 51 on the next frame and then follows 11 supports. It clears pose history on loss or a change of subject. The face fitting ONNX with 212 inputs and 442 outputs serves a different geometry pipeline. It cannot supply the missing reference SSD detector or the 120 px absolute-coordinate initialization head.

Compare the independent tracker and the solver separately. Replaying captured points tests only the camera. The end-to-end path still uses the installed detector, 160 px alignment and 120 px tracking. Close-ups, oblique faces and changes in visibility can shift sticker edges or cause different activation frames. The thermal effects and overlay clock also require chronological input for valid comparisons.

## Measuring playback

Use the same source, timestamps, controls and slot order for each renderer. Record the first draw separately. Compare the raw RGB channels before encoding, keep alpha errors separate, and inspect high-error frames. Report the full frame rate separately from subsampled runs. Subsampling can change both tracking and temporal effects.

The [texture router](../../electron/qcut-independent-effect/template-textures.ts) reuses byte-identical input planes. It retains snapshots only when all template slots together fit in 96 MiB. Include distinct moving inputs as well as repeated frames when measuring it. The editor accounts for live workers and retained planes separately.
