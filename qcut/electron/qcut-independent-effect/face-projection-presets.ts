export const FACE_PROJECTIONS = [
	{
		"family": "portrait-effect",
		"kind": "face-projection",
		"effectId": "7532854378470985001",
		"name": "全景360",
		"resourceId": "7532854378470985001",
		"packageHash": "e1d76d0465d848f573081393056f1bcd",
		"category": "7728",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_rotate",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_color",
		"secondaryDefault": 0.5,
		"extraControls": [
			{ "key": "effects_adjust_speed", "defaultValue": 0.5 },
			{ "key": "effects_adjust_range", "defaultValue": 0.5 },
			{ "key": "effects_adjust_intensity", "defaultValue": 0.2 },
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 2986,
			"sha256":
				"480526885ab7cce3cb03f72f6b2000d61f28781d3537fa971a5a526615d282f4",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiLittlePlant",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"9f9b23cd30a3e8e3d7e5d6214cf89cdc.frag",
				],
				"size": 4863,
				"sha256":
					"a7c02177770f934bb3c7c3ff93fb731fa3d328730176179f21143347f5494fd0",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiBCC_Prism",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"bafaa0ad87de182eb87df42c43abae73.frag",
				],
				"size": 4743,
				"sha256":
					"16a12f3eaa1e0aea31349ba496ff7bc5d686cda04de99e78849900913ac52a67",
			},
		],
		"layout": "panorama",
	},
	{
		"family": "portrait-effect",
		"kind": "face-projection",
		"effectId": "7549128151679487286",
		"name": "小行星",
		"resourceId": "7549128151679487286",
		"packageHash": "6058d62e3a3b014bf1396f40ba9cc710",
		"category": "7728",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_size",
		"defaultValue": 0.12,
		"secondarySlider": "effects_adjust_rotate",
		"secondaryDefault": 0.5,
		"extraControls": [
			{ "key": "effects_adjust_blur", "defaultValue": 0.2069000005722046 },
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 8224,
			"sha256":
				"8ce95897fe54398c6512b326abd4b6ffd5287af327d1177c4cda991c11c032c3",
		},
		"shaders": [
			{
				"segments": ["AmazingFeature", "xshader", "pass0.frag"],
				"size": 4200,
				"sha256":
					"be3ee9d6654782320dbb0c2211821bafedd891a1fa0226cbe083cac3be529845",
			},
		],
		"layout": "planet",
		"warp": {
			"boundary": {
				"size": 58054,
				"sha256":
					"f31332a05bf51c7191b1ea67b2b6a8ddfef5e28d99a2c97ff0771d92ce0b8ac4",
			},
			"organ": {
				"size": 28411,
				"sha256":
					"a58d9d5f13dd4107aa8da5e825a5086b3b13d0a032f84b2d18e4e4fceae7847d",
			},
			"input": 34,
			"strength": 1,
		},
	},
] as const;
