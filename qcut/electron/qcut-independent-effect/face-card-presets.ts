export const FACE_CARDS = [
	{
		"family": "portrait-effect",
		"kind": "face-card",
		"effectId": "7661913791440997656",
		"name": "文字弹跳",
		"resourceId": "7661913791440997656",
		"packageHash": "fe3fb44edf82506ed2410f3401f8a2ee",
		"category": "31759",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0.5,
		"extraControls": [
			{ "key": "effects_adjust_horizontal_shift", "defaultValue": 0.5 },
			{ "key": "effects_adjust_vertical_shift", "defaultValue": 0.5 },
		],
		"layout": "bounce",
		"script": {
			"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiExportData.lua"],
			"size": 14306,
			"sha256":
				"59e39e9a8734892d72cb1a2d4d67e65c30e5cfa7c21ab765881562ee851576e8",
		},
		"shaders": [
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
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiFaceStickerDeprecated",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"769a3da3eb4090f7103d8b82db0e428d.frag",
				],
				"size": 773,
				"sha256":
					"430dda928d03038b65f65b68b37a34391289cd44e368545adc35f1772e333cfe",
			},
		],
		"layerIds": [66, 68],
		"streams": [
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/01",
						"prefix": "01_",
						"digits": 5,
						"width": 854,
						"height": 480,
						"frames": 30,
						"size": 1023186,
						"sha256":
							"2f94d5fc76f5b211b2c825e9e08d2dacc4701605fe2f61ad7322989243665f54",
					},
				],
				"rgbaAlpha": true,
			},
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/02",
						"prefix": "02_",
						"digits": 5,
						"width": 854,
						"height": 480,
						"frames": 30,
						"size": 937320,
						"sha256":
							"a4bad6d19de8862be19c8d79d692cb554f9d9a30569ac95d3bf927c556a6180c",
					},
				],
				"rgbaAlpha": true,
			},
		],
	},
] as const;
