export const PORTRAIT_HAIR = [
	{
		"family": "portrait-effect",
		"kind": "portrait-hair",
		"effectId": "7549013597054291225",
		"name": "蓝色杀马特",
		"resourceId": "7549013597054291225",
		"packageHash": "af8fcda03256fb52f0c0d09c92377db6",
		"category": "34205",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_size",
		"defaultValue": 0.28571428571429,
		"secondarySlider": "effects_adjust_horizontal_shift",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_vertical_shift",
				"defaultValue": 0.5,
			},
		],
		"requiresSkin": true,
		"script": {
			"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiExportData.lua"],
			"size": 4200,
			"sha256":
				"6cd95b31e286902cb0ca6267d50a19d2b1bbc3c3b4def9adbe5f9cf6378c368e",
		},
		"images": [
			{
				"segments": ["AmazingFeature", "resource", "images", "lut.png"],
				"size": 50160,
				"sha256":
					"3aecf6d2363be9425e8650a990a4340e1394518a39e947a2873bb74ac0c62be9",
				"width": 512,
				"height": 512,
			},
			{
				"segments": ["AmazingFeature", "resource", "images", "toufa.png"],
				"size": 35260,
				"sha256":
					"d29ff22dc2f61e0dc95f830718be807cbdb12aaa00f2bd2b8d3f3ed7b37afaed",
				"width": 491,
				"height": 276,
			},
		],
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiSkinFilter",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"c50fa514224e32a9cafea2419ea18d0a.frag",
				],
				"size": 1131,
				"sha256":
					"e82f7285beca51430e96d8d046e3f1a202130beab7ba5b9163398d01fbbdb0ab",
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
				"size": 2533,
				"sha256":
					"f101c351cd85688f24ad03b87a17b3e7f824bc60c8e610e149ed5996c52a218d",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiSurfaceBlur",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"0ac233a84501b32b765b8ab3da49efcf.frag",
				],
				"size": 2413,
				"sha256":
					"414f5217298ff81b5c8172681ac9c0aa4b67f5818fb648b6ce9bcd9eed39540d",
			},
		],
	},
] as const;
