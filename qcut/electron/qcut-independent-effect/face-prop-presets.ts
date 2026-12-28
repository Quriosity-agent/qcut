import { PORTRAIT_FLOW } from "./portrait-transfer-presets.js";
import { BLUSH_FACE } from "./head-blush.js";
import { PHOTO_FACE } from "./face-photo-presets.js";
import { FACE_CAPTURES } from "./face-capture-presets.js";
import { MASK_PROFILES } from "./face-mask-presets.js";
import { VISOR_PROFILES } from "./visor-preset.js";
import { BEAT_GLASSES } from "./beat-glasses-preset.js";
import { HEAD_RIGS } from "./head-rig-presets.js";
import { PANEL_PROFILES } from "./face-panel-presets.js";
import { EYE_PROFILES } from "./eye-presets.js";
import { ORBIT_FACE } from "./head-orbit.js";
import { FACE_BOOTHS } from "./face-booth-presets.js";
import { EYE_MAKEUP } from "./face-makeup-presets.js";
import { SKIN_PRINT } from "./face-skin-print-preset.js";
import { HEART_EYES } from "./face-expression-preset.js";
import { FITTED_LAYERS } from "./face-fit-layers-presets.js";
import { DENSE_FACES } from "./face-dense-presets.js";
import { PEARLS_STICKER } from "./face-expression-pearls.js";
import { CUTE_STICKER } from "./face-expression-cute.js";
import { HEART_LOOK } from "./face-look-heart.js";
import { ANGEL_LOOK } from "./face-look-angel.js";
import { GOTHIC_LOOK } from "./face-look-gothic.js";
import { VAMPIRE_LOOK } from "./face-look-vampire.js";
import { WINTER_HAT } from "./face-festive-hat-preset.js";
import { HOLIDAY_TREE } from "./face-festive-tree-preset.js";
import { NEW_YEAR_LOOK } from "./face-festive-new-year.js";
import { SNOW_PROFILE } from "./face-gloss-snow.js";
import { SCAR_PROFILE } from "./face-gloss-scar.js";
import { TEARS_PROFILE } from "./face-gloss-tears.js";
import { FITTED_FACES } from "./face-fit-presets.js";
import { TINT_PROFILES } from "./face-tint-presets.js";
import { SCENE_STICKERS } from "./scene-sticker-presets.js";
import { LIQUIFY_PROFILES } from "./liquify-presets.js";
import { FACE_WARPS } from "./warp-presets.js";
import type { SeekFaceProfile } from "./seek-face.js";
import { FACE_CAPTIONS } from "./face-caption-presets.js";
import { FACE_COLOR_PRESETS } from "./seek-face-color-presets.js";
import { FACE_ECHO_PROFILES } from "./face-echo-presets.js";
import { FACE_REACTIONS } from "./seek-face-reactions.js";
import { FACE_COMPOSITIONS } from "./seek-face-compositions.js";
import { FACE_INTERACTIONS } from "./seek-face-interactions.js";
import { SEEK_FACE_PROFILES } from "./seek-face-presets.js";
const sunlight: SeekFaceProfile = {
	"family": "face-prop",
	"kind": "seek-face",
	"effectId": "7395460843107798324",
	"name": "阳光",
	"resourceId": "6986176759725036039",
	"packageHash": "7ea97e6b6156a1066459a400f0c26692",
	"category": "31759",
	"vip": false,
	"defaultDurationMs": 3000,
	"requiresMatte": true,
	"slider": "effects_adjust_speed",
	"defaultValue": 0.33,
	"secondarySlider": "effects_adjust_size",
	"secondaryDefault": 0.5,
	"extraControls": [
		{
			"key": "effects_adjust_vertical_shift",
			"defaultValue": 0.75,
		},
	],
	"streams": [
		{
			"fps": 25,
			"hold": true,
			"strips": [
				{
					"directory": "AmazingFeature/seq/yg",
					"prefix": "yg",
					"digits": 1,
					"width": 560,
					"height": 558,
					"frames": 76,
					"size": 1852717,
					"sha256":
						"dbce3031c921db3d7e1f5af5692041787b7b822c374a48577c0dc2aa205cba78",
				},
			],
			"paletteAlpha": true,
		},
	],
	"rig": {
		"anchor": "sun",
		"offset": [-0.2, 1, -0.8],
		"scale": [4.8, 4.8],
		"detector": "periodic",
	},
};

export const FACE_PROP_PROFILES = [
	{
		"family": "face-prop",
		"kind": "face-prop",
		"effectId": "7395461320050593064",
		"name": "敲打",
		"resourceId": "6986918523704447501",
		"packageHash": "5824f54505eb17857ec163aef88fe3e7",
		"category": "31759",
		"vip": false,
		"requiresMatte": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0.5,
		"streams": [
			{
				"fps": 25,
				"paletteAlpha": true,
				"hold": false,
				"strips": [
					{
						"width": 640,
						"height": 550,
						"directory": "AmazingFeature/seq/cz",
						"prefix": "cz_",
						"frames": 52,
						"digits": 1,
						"size": 1869084,
						"sha256":
							"540e3dc7fa9a4659ed50a7684cb06001142afb897a424d848a7c854bbbfacff1",
					},
				],
			},
		],
	},
	{
		"family": "face-prop",
		"kind": "face-prop",
		"effectId": "7395460797691972899",
		"name": "憔悴",
		"resourceId": "6986160256103485989",
		"packageHash": "a14400a6b53946a4566ac555c5af6d9a",
		"category": "31759",
		"vip": false,
		"requiresMatte": false,
		"slider": "effects_adjust_size",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_background_animation",
		"secondaryDefault": 1,
		"extraControls": [
			{
				"key": "effects_adjust_vertical_shift",
				"defaultValue": 0.75,
			},
		],
		"streams": [
			{
				"fps": 16,
				"paletteAlpha": true,
				"hold": true,
				"strips": [
					{
						"width": 360,
						"height": 256,
						"directory": "AmazingFeature/seq/a_2",
						"prefix": "a",
						"frames": 11,
						"digits": 1,
						"size": 67250,
						"sha256":
							"64028febff315d1fe5b392d4cb64765605d9d191badac10a1e7a90b2bbc9bde4",
					},
				],
			},
			{
				"fps": 10,
				"paletteAlpha": true,
				"hold": false,
				"strips": [
					{
						"width": 332,
						"height": 400,
						"directory": "AmazingFeature/seq/b",
						"prefix": "b_",
						"frames": 25,
						"digits": 1,
						"size": 468822,
						"sha256":
							"a65f86eb738d3f6d542110a84294c25863c341e3135bc2e05755e301de94d104",
					},
				],
			},
			{
				"fps": 10,
				"paletteAlpha": true,
				"hold": false,
				"strips": [
					{
						"width": 248,
						"height": 500,
						"directory": "AmazingFeature/seq/a",
						"prefix": "a_",
						"frames": 25,
						"digits": 1,
						"size": 331972,
						"sha256":
							"48d0ba1edd4c21bec7eac2a5537c2a6044b415431ab9eda2762ef2709ea00202",
					},
				],
			},
		],
	},
	{
		"family": "face-prop",
		"kind": "face-prop",
		"effectId": "7395460849734880546",
		"name": "懵",
		"resourceId": "6980272649066779143",
		"packageHash": "fd8366e8871999977d0b40f1e4b1b98b",
		"category": "31759",
		"vip": false,
		"requiresMatte": true,
		"slider": "effects_adjust_background_animation",
		"defaultValue": 1,
		"secondarySlider": "sticker",
		"secondaryDefault": 1,
		"streams": [
			{
				"fps": 30,
				"paletteAlpha": true,
				"hold": true,
				"strips": [
					{
						"width": 211,
						"height": 320,
						"directory": "AmazingFeature/seq/m",
						"prefix": "m_",
						"frames": 50,
						"digits": 1,
						"size": 1174428,
						"sha256":
							"4b15df80a60aac7dce108bc2a49d3613c397462b6799108f49d1974dceb94801",
					},
				],
			},
			{
				"fps": 30,
				"paletteAlpha": true,
				"hold": true,
				"strips": [
					{
						"width": 320,
						"height": 320,
						"directory": "AmazingFeature/seq/wh",
						"prefix": "wh_",
						"frames": 49,
						"digits": 1,
						"size": 480771,
						"sha256":
							"a51833c34a2607eb8c8babbfbf00ac9dffb816e3c5cc9cc0c56b3eaf39f210b3",
					},
				],
			},
		],
	},
	...SEEK_FACE_PROFILES,
	...FACE_INTERACTIONS,
	...FACE_COMPOSITIONS,
	...FACE_REACTIONS,
	...FACE_CAPTIONS,
	sunlight,
	...FACE_COLOR_PRESETS,
	...FACE_ECHO_PROFILES,
	...FACE_WARPS,
	...LIQUIFY_PROFILES,
	...SCENE_STICKERS,
	...PORTRAIT_FLOW,
	BLUSH_FACE,
	ORBIT_FACE,
	...EYE_MAKEUP,
	...FACE_BOOTHS,
	SKIN_PRINT,
	HEART_EYES,
	...FITTED_LAYERS,
	...DENSE_FACES,
	PEARLS_STICKER,
	CUTE_STICKER,
	HEART_LOOK,
	ANGEL_LOOK,
	GOTHIC_LOOK,
	VAMPIRE_LOOK,
	WINTER_HAT,
	HOLIDAY_TREE,
	NEW_YEAR_LOOK,
	SNOW_PROFILE,
	SCAR_PROFILE,
	TEARS_PROFILE,
	...FITTED_FACES,
	...TINT_PROFILES,
	...EYE_PROFILES,
	...PANEL_PROFILES,
	...FACE_CAPTURES,
	PHOTO_FACE,
	...HEAD_RIGS,
	...BEAT_GLASSES,
	...VISOR_PROFILES,
	...MASK_PROFILES,
] as const;
