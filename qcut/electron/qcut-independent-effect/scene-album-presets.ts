const albumDefaults = {
	"family": "seek",
	"category": "39654",
	"vip": true,
	"slider": "effects_adjust_speed",
	"defaultValue": 0.5,
	"secondarySlider": "effects_adjust_background_animation",
	"secondaryDefault": 0.1,
	"extraControls": [
		{
			"key": "effects_adjust_distortion",
			"defaultValue": 0.2,
		},
		{
			"key": "effects_adjust_soft",
			"defaultValue": 0.3,
		},
		{
			"key": "effects_adjust_horizontal_chromatic",
			"defaultValue": 0.4,
		},
		{
			"key": "effects_adjust_horizontal_shift",
			"defaultValue": 0.5,
		},
		{
			"key": "effects_adjust_luminance",
			"defaultValue": 0.6,
		},
		{
			"key": "effects_adjust_noise",
			"defaultValue": 0.7,
		},
		{
			"key": "effects_adjust_rotate",
			"defaultValue": 0.8,
		},
		{
			"key": "effects_adjust_sharpen",
			"defaultValue": 0.9,
		},
	],
	"textures": [
		{
			"name": "slot1",
			"width": 300,
			"height": 300,
			"jpegTable": true,
			"file": "AmazingFeature/image/Sample1.jpg",
			"size": 41543,
			"sha256":
				"69cf89184acee640e508305de51461b0591c3cb9cf16e1a6b63a1713670e2f98",
		},
		{
			"name": "slot2",
			"width": 300,
			"height": 300,
			"jpegTable": true,
			"file": "AmazingFeature/image/Sample2.jpg",
			"size": 24013,
			"sha256":
				"9290d436942f2372872bc8aa860882155c087362340307df1f88ce7b545eba35",
		},
		{
			"name": "slot3",
			"width": 300,
			"height": 300,
			"jpegTable": true,
			"file": "AmazingFeature/image/Sample3.jpg",
			"size": 7935,
			"sha256":
				"8a8b1774e9f05a08c30b98a71541049104fbea8a169aafd7c4d05208fe49ba3c",
		},
		{
			"name": "slot4",
			"width": 300,
			"height": 300,
			"jpegTable": true,
			"file": "AmazingFeature/image/Sample4.jpg",
			"size": 13125,
			"sha256":
				"cd423072b2a0a97cf0e6a73d2e028eab899c2a9ec894b48c9db9d345aa028ca5",
		},
		{
			"name": "slot5",
			"width": 300,
			"height": 300,
			"jpegTable": true,
			"file": "AmazingFeature/image/Sample5.jpg",
			"size": 9247,
			"sha256":
				"d2edc85e0993992769fca0323a8afb830293309c030d82b925837fc22c2928f5",
		},
		{
			"name": "slot6",
			"width": 300,
			"height": 300,
			"jpegTable": true,
			"file": "AmazingFeature/image/Sample6.jpg",
			"size": 9378,
			"sha256":
				"dbb6ed6cb1c8d30c666651811c34b6a92ec263c01dc0f43c659d28df49c848ab",
		},
		{
			"name": "slot7",
			"width": 300,
			"height": 300,
			"jpegTable": true,
			"file": "AmazingFeature/image/Sample7.jpg",
			"size": 9519,
			"sha256":
				"e48f41720ddde9a20db357e3b7ef8c989b1216179db5ca61a16e09976b62a938",
		},
		{
			"name": "slot8",
			"width": 300,
			"height": 300,
			"jpegTable": true,
			"file": "AmazingFeature/image/Sample8.jpg",
			"size": 7552,
			"sha256":
				"1fc3c8a99c1987df8051467ea41e5f94b93ce7d5bdcc9ddd1fa1d9141db60707",
		},
		{
			"name": "slot9",
			"width": 300,
			"height": 300,
			"jpegTable": true,
			"file": "AmazingFeature/image/Sample9.jpg",
			"size": 7092,
			"sha256":
				"c6c8765f1ca75b66ed6cd7562873ed10672d06e67518c02ff42628c0fa2fd3d1",
		},
		{
			"name": "slot10",
			"width": 300,
			"height": 300,
			"jpegTable": true,
			"file": "AmazingFeature/image/Sample10.jpg",
			"size": 9821,
			"sha256":
				"259be5cc23d504d14b1f41439c6aa3d1f58bff5d1fca30ff3595caf36d25cb18",
		},
	],
} as const;

export const SCENE_ALBUM_PRESETS = [
	{
		...albumDefaults,

		"kind": "zigzag-album",
		"effectId": "7616277580622089513",
		"name": "卡片切换",
		"resourceId": "7616277580622089513",
		"packageHash": "e8ed3ac59c47f9b5da944c2a5cd842be",
		"fragment": {
			"file": "AmazingFeature/js/ThreeJS/scriptScene.js",
			"size": 25805,
			"sha256":
				"d7c3adea9051344641790b53dad08ceb6d2e8122421c86d4846321b7ea1cc3d0",
		},
		"stages": [
			{
				"file": "AmazingFeature/js/JSSys.js",
				"size": 14028,
				"sha256":
					"c224894714a99674e7dc2bb58bf2dbe1344bc5524a1cc8282cb37dc90a58ba24",
			},
		],
		"defaultDurationMs": 5000,
	},
	{
		...albumDefaults,

		"kind": "spiral-album",
		"effectId": "7623376339902532910",
		"name": "回忆漩涡",
		"resourceId": "7623376339902532910",
		"packageHash": "5bb1e90dcc7bbdc23b15e72fc0438dc5",
		"fragment": {
			"file": "AmazingFeature/js/ThreeJS/scriptScene.js",
			"size": 15749,
			"sha256":
				"9665a2faff4802b8a5c9b34ba81465d4fb07565ae914e753eec484333a81b53c",
		},
		"stages": [
			{
				"file": "AmazingFeature/js/JSSys.js",
				"size": 14028,
				"sha256":
					"c224894714a99674e7dc2bb58bf2dbe1344bc5524a1cc8282cb37dc90a58ba24",
			},
		],
		"defaultDurationMs": 5000,
	},
	{
		...albumDefaults,

		"kind": "stair-album",
		"effectId": "7582049086971383091",
		"name": "层层降落",
		"resourceId": "7582049086971383091",
		"packageHash": "bdf80ba848c5df18e7baf7ab583422aa",
		"fragment": {
			"file": "AmazingFeature/js/ThreeJS/scriptScene.js",
			"size": 26425,
			"sha256":
				"3f1c35ae97b7c89aef94a8b1673ffeaa900cf0d7887c260a456b9f34a92e377e",
		},
		"stages": [
			{
				"file": "AmazingFeature/js/JSSys.js",
				"size": 14028,
				"sha256":
					"d6bccffc3a77e54e3ac7762889fadf0126042b06e6679f3e0fcc22f3aa652409",
			},
		],
		"defaultDurationMs": 10000,
	},
	{
		...albumDefaults,

		"kind": "slice-album",
		"effectId": "7623375113718680841",
		"name": "镜头切片",
		"resourceId": "7623375113718680841",
		"packageHash": "87d93a7e22d864b56e3596409c5859ef",
		"fragment": {
			"file": "AmazingFeature/js/ThreeJS/scriptScene.js",
			"size": 16271,
			"sha256":
				"9761fb4896558da05217d393ba68a251e34724bd7cab80ec722360bd301058b4",
		},
		"stages": [
			{
				"file": "AmazingFeature/js/JSSys.js",
				"size": 14028,
				"sha256":
					"c224894714a99674e7dc2bb58bf2dbe1344bc5524a1cc8282cb37dc90a58ba24",
			},
		],
		"defaultDurationMs": 5000,
	},
	{
		...albumDefaults,

		"kind": "strip-album",
		"effectId": "7615183947777051947",
		"name": "碎片滑屏",
		"resourceId": "7615183947777051947",
		"packageHash": "5d2cee5b92aeefd8cf9deeaacb3f492f",
		"fragment": {
			"file": "AmazingFeature/js/ThreeJS/scriptScene.js",
			"size": 24160,
			"sha256":
				"595e829066045677e4db3320e2583b90aa0282f6f96dc0a11397bab3d4c27300",
		},
		"stages": [
			{
				"file": "AmazingFeature/js/JSSys.js",
				"size": 14028,
				"sha256":
					"adb7f40d1779622b71110c58665584fc3fc9567b0eb2f8ebf7bf48da315049b3",
			},
		],
		"defaultDurationMs": 6000,
	},
] as const;
