import type { SeekFaceProfile } from "./seek-face.js";
export const FACE_COMPOSITIONS: readonly SeekFaceProfile[] = [
	{
		"family": "face-prop",
		"kind": "seek-face",
		"effectId": "7399499069711846671",
		"name": "梦境",
		"resourceId": "7039963252612141598",
		"packageHash": "0933d27f066f91dad23ede6750562df1",
		"category": "38501",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_size",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_filter",
		"secondaryDefault": 0.5,
		"extraControls": [
			{ "key": "effects_adjust_vertical_shift", "defaultValue": 0.5 },
		],
		"rig": {
			"offset": [-0.28, 1.01, -0.745],
			"scale": [5.7, 5.7],
			"follow": [-0.1793423, -0.0123873],
			"clipOrigin": 0.22,
			"anchor": "graded",
		},
		"streams": [
			{
				"fps": 16,
				"paletteAlpha": true,
				"strips": [
					{
						"directory": "AmazingFeature/seq/Untitled_2",
						"prefix": "",
						"digits": 3,
						"width": 720,
						"height": 720,
						"frames": 50,
						"size": 11887833,
						"sha256":
							"fb2015f97f6e90f7b68d1fa08cd5eda17fd027896d78de3d8c665a53f1e55099",
					},
				],
			},
			{
				"fps": 1,
				"strips": [
					{
						"directory": "AmazingFeature/image",
						"prefix": "filter",
						"singleFile": true,
						"digits": 1,
						"width": 512,
						"height": 512,
						"frames": 1,
						"size": 276709,
						"sha256":
							"92311dccfa4eec5224f999b127a935e300957748ab94200c2d4b18a5f3054a4d",
					},
				],
			},
		],
	},
	{
		"family": "face-prop",
		"kind": "seek-face",
		"effectId": "7399499040922127631",
		"name": "捕梦",
		"resourceId": "7038866261677183524",
		"packageHash": "31b94eebcdad10155bfc4c1fb24f56e1",
		"category": "38501",
		"vip": true,
		"defaultDurationMs": 30000,
		"requiresMatte": false,
		"slider": "effects_adjust_size",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_filter",
		"secondaryDefault": 0.5,
		"extraControls": [
			{ "key": "effects_adjust_vertical_shift", "defaultValue": 0.5 },
		],
		"rig": {
			"offset": [-0.48, -1.29, -0.745],
			"scale": [5.9, 5.9],
			"follow": [-0.17941, -0.0090243],
			"clipOrigin": 0.22,
			"anchor": "graded",
		},
		"streams": [
			{
				"fps": 16,
				"paletteAlpha": true,
				"strips": [
					{
						"directory": "AmazingFeature/seq/Untitled",
						"prefix": "",
						"digits": 3,
						"width": 720,
						"height": 480,
						"frames": 48,
						"size": 7949987,
						"sha256":
							"a0a346542b34f63bf459394da8d368c75f18d81e7a9932f21a54457073f84362",
					},
				],
			},
			{
				"fps": 1,
				"strips": [
					{
						"directory": "AmazingFeature/image",
						"prefix": "filter",
						"singleFile": true,
						"digits": 1,
						"width": 512,
						"height": 512,
						"frames": 1,
						"size": 276709,
						"sha256":
							"92311dccfa4eec5224f999b127a935e300957748ab94200c2d4b18a5f3054a4d",
					},
				],
			},
		],
	},
	{
		"family": "face-prop",
		"kind": "seek-face",
		"effectId": "7395461421363973391",
		"name": "衰",
		"resourceId": "6995855600764588557",
		"packageHash": "0892fb86b5b54e7a8f6abf763a2c94ff",
		"category": "31759",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_size",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_vertical_shift",
		"secondaryDefault": 0.5,
		"extraControls": [
			{ "key": "effects_adjust_background_animation", "defaultValue": 0.8 },
		],
		"rig": {
			"offset": [-0.3, 2.6, -0.8],
			"scale": [5.5, 5.0],
			"follow": [-0.167031, 0.0227087],
			"anchor": "storm",
		},
		"streams": [
			{
				"fps": 21,
				"paletteAlpha": true,
				"strips": [
					{
						"directory": "AmazingFeature/seq/fw",
						"prefix": "fw_",
						"digits": 1,
						"width": 367,
						"height": 360,
						"frames": 42,
						"size": 1715277,
						"sha256":
							"27a3e5742a36769fd8d5a62fb0e3d5c9e780d1972927d79bc1768942786099e9",
					},
				],
			},
			{
				"fps": 21,
				"paletteAlpha": true,
				"strips": [
					{
						"directory": "AmazingFeature/seq/fh",
						"prefix": "fh_",
						"digits": 1,
						"width": 475,
						"height": 600,
						"frames": 42,
						"size": 629367,
						"sha256":
							"3a21e1a1fd2fffa08df2772edf6e32f98dccdbc51b2fe37ffdac5e3a5ea88c1f",
					},
				],
			},
		],
	},
];
