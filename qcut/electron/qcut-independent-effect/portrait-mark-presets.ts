export const PORTRAIT_MARKS = [
	{
		"family": "portrait-effect",
		"kind": "portrait-lumi",
		"effectId": "7527338031813250329",
		"name": "血条掉血",
		"resourceId": "7527338031813250329",
		"packageHash": "3a6b085d63a2d9ca9ab8a634446c6c86",
		"category": "34207",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"script": {
			"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiExportData.lua"],
			"size": 30929,
			"sha256":
				"56e1bf9166df4b5db3063255342f5fb23d89099ba782921039c64be17d3b3281",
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
					"LumiMatting",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"b7f678c077cbaa20d133605093bac99a.frag",
				],
				"size": 3083,
				"sha256":
					"0322e9fd6366a04f5ac53378e55cf6666559160f6fb4c3271189b6699d6e698b",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiFill",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"d1bebb0dbe4f9d4ad345f03a2ffd3029.frag",
				],
				"size": 2154,
				"sha256":
					"edb2d23aa4c56b38a3579179e140314a73355c54def680e40f85561267c46af2",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiRoughEdge",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"c02eb4adbfb68af021e27a083364184e.frag",
				],
				"size": 2019,
				"sha256":
					"60c0d4d212f65f290cc690512158fe73eb4b9354234576bfd4984a8fc5199072",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiRoughEdge",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"d394df04c89e675fdfe146b34dddcf1f.frag",
				],
				"size": 2019,
				"sha256":
					"3867fadb5f3d53882b7df0129ec6f8827267ddc89bc6e732af25a97d24917611",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiRoughEdge",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"2ef3cf45ad47a5b3df4efd237c995c58.frag",
				],
				"size": 6484,
				"sha256":
					"c2e210b44422b03b69e258b4e9776c352658dc995802af82a8d4452594f78d71",
			},
		],
		"layout": "hearts",
		"clips": [],
		"streams": [
			{
				"fps": 30,
				"rgbaAlpha": true,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/xiaoqiuyundong",
						"prefix": "jiantouyundong_",
						"startIndex": 0,
						"digits": 5,
						"frames": 22,
						"width": 512,
						"height": 512,
						"size": 49435,
						"sha256":
							"53e83a86c30759b8fd260365f1f4c146a80ce29dcb36194d30c665e49d6d4ff4",
					},
				],
			},
			{
				"fps": 30,
				"rgbaAlpha": true,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/aixinshang",
						"prefix": "aixinshang_",
						"startIndex": 0,
						"digits": 5,
						"frames": 45,
						"width": 512,
						"height": 512,
						"size": 918810,
						"sha256":
							"d48f6ff04f6ca8d8b0bf2800b92a118811dc0a7e5ff5c11e3d37ceaf6c652d26",
					},
				],
			},
			{
				"fps": 30,
				"rgbaAlpha": true,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/aixinxia",
						"prefix": "aixinxia_",
						"startIndex": 45,
						"digits": 5,
						"frames": 45,
						"width": 512,
						"height": 512,
						"size": 834090,
						"sha256":
							"8630cbcd33238b37e706efd47efd298f145d6e77e61081896264c01934b280fc",
					},
				],
			},
		],
	},
] as const;
