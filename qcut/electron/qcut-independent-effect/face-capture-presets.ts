import type { PanelProfile } from "./face-panel.js";
export const FACE_CAPTURES: readonly PanelProfile[] = [
	{
		"family": "face-prop",
		"kind": "face-panel",
		"effectId": "7395461337326947584",
		"name": "哈哈哈",
		"resourceId": "6993187958685700638",
		"packageHash": "ec4dd4c0db496be8885b668af0e7b79b",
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
				"defaultValue": 0.5,
			},
		],
		"layout": "laughter",
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 9371,
			"sha256":
				"ff19c779ab90457fa8f3b81d46a85f15fb894de83ea9592bf8c1d0644aefe352",
		},
		"images": [],
		"shaders": [
			{
				"segments": ["AmazingFeature", "xshader", "gles2_yvsong.frag"],
				"size": 8411,
				"sha256":
					"e0fd7e1f898e2b6daa5332f594e0bccfe24a3ed13b76997153e1504e51bbfdac",
			},
		],
		"streams": [
			{
				"fps": 24,
				"paletteAlpha": true,
				"strips": [
					{
						"directory": "AmazingFeature/seq/HHH",
						"prefix": "HHH_",
						"digits": 1,
						"width": 384,
						"height": 308,
						"frames": 1,
						"size": 33390,
						"sha256":
							"43652b50cb4609c02a8d4798d0b04b20d3d976f385ee13f6a1ca80767f68983f",
					},
				],
			},
			{
				"fps": 24,
				"paletteAlpha": true,
				"strips": [
					{
						"directory": "AmazingFeature/seq/HHH",
						"prefix": "HHH_",
						"digits": 1,
						"width": 480,
						"height": 385,
						"frames": 15,
						"size": 690370,
						"sha256":
							"d1495548b50166f0a7f7f32165bc52559dbc37d13d11428bceba46fa34b29954",
						"startIndex": 1,
					},
				],
			},
		],
	},
	{
		"family": "face-prop",
		"kind": "face-panel",
		"effectId": "7399499255695625507",
		"name": "局部模糊",
		"resourceId": "7036282000780562981",
		"packageHash": "b7dc4005f0e61636c135ca017fc18f30",
		"category": "38501",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_filter",
		"defaultValue": 1,
		"secondarySlider": "effects_adjust_noise",
		"secondaryDefault": 1,
		"extraControls": [
			{
				"key": "effects_adjust_horizontal_chromatic",
				"defaultValue": 0.75,
			},
			{
				"key": "effects_adjust_vertical_chromatic",
				"defaultValue": 0.75,
			},
			{
				"key": "effects_adjust_blur",
				"defaultValue": 1,
			},
		],
		"layout": "blur-bar",
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 10504,
			"sha256":
				"8c677dad761162c6e4acd8e539528c63af1e4b7b5a28cf7106b2671686f1bf44",
		},
		"images": [],
		"shaders": [
			{
				"segments": ["AmazingFeature", "xshader", "pass00.frag"],
				"size": 363,
				"sha256":
					"a349a972d42ed8e161b408d9756bfb52b9e79f10a58feb81bfa8cdec12f01a1d",
			},
			{
				"segments": ["AmazingFeature", "xshader", "pass2.frag"],
				"size": 1264,
				"sha256":
					"7e920010239bb38eb2ba94ea70439f69a701cf954d610a466726d19a8efb4c50",
			},
			{
				"segments": ["AmazingFeature", "xshader", "pass1.frag"],
				"size": 486,
				"sha256":
					"e58eebc11b94d5087cf02e72b5eef7e6025f3bfceaae66401e54b046786a3599",
			},
			{
				"segments": ["AmazingFeature", "xshader", "pass0.frag"],
				"size": 2083,
				"sha256":
					"95423db5f585fa65b09b3b42f610936d4d7f3f88faf490b28950bbd156055504",
			},
			{
				"segments": ["AmazingFeature", "xshader", "pass3.frag"],
				"size": 1719,
				"sha256":
					"b4fbf88b22a63bc0cf0aac076f8568752edf63327fbd883edd6c272447cee523",
			},
			{
				"segments": ["AmazingFeature", "xshader", "gles2_yvsong.frag"],
				"size": 532,
				"sha256":
					"2263322bee7cd090d73ee22fdf7e652de7e071e42b82f7d092dde35bb60b66a1",
			},
		],
		"streams": [],
	},
	{
		"family": "face-prop",
		"kind": "face-panel",
		"effectId": "7399498619201654051",
		"name": "局部马赛克",
		"resourceId": "7034092576726585869",
		"packageHash": "46e3858e6e30be3bee251d60e730eac4",
		"category": "38501",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_range",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0.5,
		"layout": "mosaic",
		"script": {
			"segments": ["AmazingFeature", "lua", "BachAlgorithm.lua"],
			"size": 10617,
			"sha256":
				"9c2ede5b839a756bf658bc3944e9af0705418b996a81fa7f3cb88d25326ebfb5",
		},
		"images": [],
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"4683c698439ecd63a4b099e61144936f",
					"shaderGLES",
					"44386b0722811c3e5037de8529f4f8b6.frag",
				],
				"size": 5172,
				"sha256":
					"2ac2ccc58e3cb79f0b306a122989d0c0cb9a8157815d0b56cdd3ce6339a11dc8",
			},
		],
		"streams": [],
	},
];
