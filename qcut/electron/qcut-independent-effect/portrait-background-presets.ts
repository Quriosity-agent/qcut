export const PORTRAIT_BACKGROUNDS = [
	{
		"family": "portrait-effect",
		"kind": "portrait-lumi",
		"effectId": "7601010856134184217",
		"name": "粉红心心",
		"resourceId": "7601010856134184217",
		"packageHash": "8862676bf63c52398cb4fadf85dcb636",
		"category": "39654",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_color",
				"defaultValue": 0.5,
			},
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiExportData.lua"],
			"size": 9935,
			"sha256":
				"8b585182e13c77c5f91dec9afdad0fe91939484ac4cd2fcd1f9134d928a12237",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiMatting",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"b7f678c077cbaa20d133605093bac99a.frag",
				],
				"size": 2533,
				"sha256":
					"f101c351cd85688f24ad03b87a17b3e7f824bc60c8e610e149ed5996c52a218d",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiTemperatureTone",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"f6f986ea59ba02168b51f0f14e3b21b4.frag",
				],
				"size": 457,
				"sha256":
					"6c71667cd99dfa654e4f7cd53723fb3858429666ee73156b7595e4f0bc17d2b8",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiAnimSeqLoadAndCrop",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"eade43c2f1bac03288c074b3071433fe.frag",
				],
				"size": 3669,
				"sha256":
					"cad2966ff735e42a7a8216d079ed833dd1f40764b1a19f39e2a711f038209109",
			},
		],
		"layout": "pink",
		"streams": [],
		"clips": [
			{
				"file": "AmazingFeature/resource/video/01~1.mp4",
				"size": 739674,
				"sha256":
					"e62f5936f38e37440072ec6926c60d225e935eeae8654bf157574856f0392f1f",
				"width": 800,
				"height": 450,
				"fps": 25,
				"frames": 75,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/02~1.mp4",
				"size": 620569,
				"sha256":
					"33d48c9e857501a2d48a17b113f1b99c4d6b06f9e41147b6503add63abbf924a",
				"width": 450,
				"height": 800,
				"fps": 30,
				"frames": 75,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/03~1.mp4",
				"size": 523671,
				"sha256":
					"f7a7c9c7b6dc88acae3ce04b02b679bdcd2789fc9191e6f4c92c58ca58d9460d",
				"width": 800,
				"height": 340,
				"fps": 30,
				"frames": 75,
				"packed": false,
			},
		],
		"images": [],
	},
] as const;
