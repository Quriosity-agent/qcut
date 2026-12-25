# Multi-input effect replay

Run from the QCut package root with its Bun dependencies installed. The planner covers the 14 specific revisions in [multi-input-presets.ts](../../electron/qcut-independent-effect/multi-input-presets.ts). The CPU and GPU replay paths currently render **立方向下**. They are research tools, separate from the single-input discovery list. The material package and source frames stay local.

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
