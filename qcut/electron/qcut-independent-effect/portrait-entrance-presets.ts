export const PORTRAIT_ENTRANCES = [
	{
		"family": "portrait-effect",
		"kind": "portrait-entrance",
		"effectId": "7656455471389265177",
		"name": "人物出场",
		"resourceId": "7656455471389265177",
		"packageHash": "b7c3f5bb438bd4ab39b738e665d334da",
		"category": "34203",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_range",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_color",
				"defaultValue": 0.25,
			},
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiExportData.lua"],
			"size": 13927,
			"sha256":
				"ba38424fbae461880619417e6bff1a0b9c0e33f7b6df4313c892c9a41ead8a1a",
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
					"LumiWideStroke",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"b9ea8e71b9c3d908a2000a5732d3908d.frag",
				],
				"size": 1002,
				"sha256":
					"c8d74a1ab413555197b27451644dfc970ede402c463d1107a9c5b2995821b997",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiWideStroke",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"c03556d95287b9fe397271c7d7156939.frag",
				],
				"size": 1002,
				"sha256":
					"22b9fa9acea87329ffac795c1e6da2da4882e7520ed9407114cd5f3492ab886e",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiWideStroke",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"d2f076c98b8e058b32a79c6ecd8bf147.frag",
				],
				"size": 2204,
				"sha256":
					"23d4b018f5c4dcc658577f0c0d578984b8ddc0cdd443da7b1685491dbf18dfe1",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiWideStroke",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"d7a7f4fad70fb220b4fc1530fa3e3f03.frag",
				],
				"size": 1107,
				"sha256":
					"71c1f4e2b24f42048a24e8d60fdeb953cb3a392c0f3e9e9d4e9ddf9f08ab3d49",
			},
		],
		"controller": {
			"segments": [
				"AmazingFeature",
				"effects",
				"LumiWideStroke",
				"js",
				"contour.js",
			],
			"size": 5258,
			"sha256":
				"86475e589ec3fa6a6a5882ae66c4a314c045e86887a3091ce0ab7d415072d6bf",
		},
		"streams": [
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/dh02",
						"prefix": "dh02_",
						"startIndex": 0,
						"digits": 5,
						"frames": 57,
						"width": 480,
						"height": 480,
						"size": 967760,
						"sha256":
							"65087706f3dc04d6d317667ef942409bde94226278a6039f10229c6de63eea8c",
					},
				],
			},
		],
		"clips": [
			{
				"file": "AmazingFeature/resource/video/bj16-9.01.mp4",
				"size": 2074990,
				"sha256":
					"aeb4bdb36e34abde9ae307c66090f0d064f76182daa8bad2771e0f9733eb53b7",
				"width": 854,
				"height": 480,
				"fps": 30,
				"durationMs": 3179,
				"frames": 95,
				"packed": false,
			},
		],
	},
] as const;
