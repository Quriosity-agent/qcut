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
