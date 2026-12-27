export const PORTRAIT_RAYS = [
	{
		"family": "portrait-effect",
		"kind": "portrait-rays",
		"effectId": "7540497295285046553",
		"name": "高光时刻",
		"resourceId": "7540497295285046553",
		"packageHash": "7ef450192b0787c7d4a03e3de9abc6a4",
		"category": "34207",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_size",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_background_animation",
		"secondaryDefault": 0.5,
		"script": {
			"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiExportData.lua"],
			"size": 9009,
			"sha256":
				"19ed5514c8dd82e5e2da6cac799b471e0d6f9e7231336302a544ad48bc547967",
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
					"LumiUniversalStroke",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"fb0fe3f9ecebf3367a2297767d8469fa.frag",
				],
				"size": 215,
				"sha256":
					"9934e58c7b887a18e08185ea24d093dea2d6ca6cf40753da3826e8bd1b92da81",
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
		"images": [
			{
				"segments": ["AmazingFeature", "resource", "images", "baise.png"],
				"size": 988,
				"sha256":
					"dd621d6fc4341c59447fe09d54301943f461dc75d233874d347d07d5ed445a71",
				"width": 500,
				"height": 18,
			},
		],
		"clips": [
			{
				"file": "AmazingFeature/resource/video/guangmang1-1.mp4",
				"size": 363060,
				"sha256":
					"ca1273984a16d55a0dea02f6ceec284297d8aded699894f15d44e69cdae6272e",
				"width": 1000,
				"height": 500,
				"frames": 72,
				"fps": 24,
				"packed": true,
				"aspect": "1_1",
			},
			{
				"file": "AmazingFeature/resource/video/guangmang16-9_mp4.mp4",
				"size": 478975,
				"sha256":
					"b987da93c125ce3e40d0c89ba2f0387ec1ae62fa3a69001c421a9fd962673f91",
				"width": 1778,
				"height": 500,
				"frames": 72,
				"fps": 24,
				"packed": true,
				"aspect": "16_9",
			},
			{
				"file": "AmazingFeature/resource/video/guangmang9-16_mp4.mp4",
				"size": 469876,
				"sha256":
					"907a9bfe8feb065485d2a9288155c63df0f3f73ba4379e25eb773b01c138a823",
				"width": 562,
				"height": 500,
				"frames": 72,
				"fps": 24,
				"packed": true,
				"aspect": "9_16",
			},
			{
				"file": "AmazingFeature/resource/video/guangmang3-4_mp4.mp4",
				"size": 485238,
				"sha256":
					"11bad6e402c35b69e5652e45aee3fdcc2f7439b25effb248594eefa59686fa2f",
				"width": 750,
				"height": 500,
				"frames": 72,
				"fps": 24,
				"packed": true,
				"aspect": "3_4",
			},
			{
				"file": "AmazingFeature/resource/video/guangmang4-3_mp4.mp4",
				"size": 549374,
				"sha256":
					"04835b82673f5a90d07433e8e3bc3a3f3f9ebe2d59d886dc49bc2655b80f6d98",
				"width": 1332,
				"height": 500,
				"frames": 72,
				"fps": 24,
				"packed": true,
				"aspect": "4_3",
			},
		],
	},
] as const;
