import type { SeekFaceProfile } from "./seek-face.js";
export const FACE_INTERACTIONS: readonly SeekFaceProfile[] = [
	{
		"family": "face-prop",
		"kind": "seek-face",
		"effectId": "7399498731000794403",
		"name": "圣诞帽",
		"resourceId": "7034784053609894430",
		"packageHash": "28d03dd76d33550ab20039a230f54031",
		"category": "34205",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_size",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_vertical_shift",
		"secondaryDefault": 0.5,
		"extraControls": [{ "key": "effects_adjust_rotate", "defaultValue": 0.3 }],
		"rig": { "offset": [0.9, 4.2, 0], "scale": [1.8, 1.8], "anchor": "hat" },
		"streams": [
			{
				"fps": 8,
				"paletteAlpha": true,
				"strips": [
					{
						"directory": "AmazingFeature/seq/000",
						"prefix": "000_",
						"digits": 3,
						"width": 720,
						"height": 720,
						"frames": 6,
						"size": 2195561,
						"sha256":
							"37fddb7b9fbeb8168417ae263e60a26ed563327409d09303436895a818500fd9",
					},
				],
			},
		],
	},
	{
		"family": "face-prop",
		"kind": "seek-face",
		"effectId": "7395461532919860532",
		"name": "拽酷红眼",
		"resourceId": "6979861988935471623",
		"packageHash": "189f4507c149315641b84f03d1886aac",
		"category": "31759",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_size",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_vertical_shift",
		"secondaryDefault": 0.5,
		"extraControls": [
			{ "key": "effects_adjust_horizontal_shift", "defaultValue": 0.5 },
		],
		"rig": {
			"offset": [0.05, 0.4, 0.8],
			"scale": [4, 4],
			"anchor": "eyes",
			"detector": "compact",
		},
		"streams": [
			{
				"fps": 25,
				"paletteAlpha": true,
				"strips": [
					{
						"directory": "AmazingFeature/seq/a",
						"prefix": "a_",
						"digits": 1,
						"width": 560,
						"height": 194,
						"frames": 72,
						"size": 721820,
						"sha256":
							"262eef24ec9d1bcff01f83c1021106834da254d6a02079243953c2c106067ee0",
					},
				],
			},
		],
	},
];
