export const PORTRAIT_STAGES = [
	{
		"family": "portrait-effect",
		"kind": "portrait-split",
		"effectId": "7565179108095937816",
		"name": "冲出屏幕",
		"resourceId": "7565179108095937816",
		"packageHash": "ad5f44fab56e257ac321c7e25310e0c5",
		"category": "39654",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"layout": "breakout",
		"short": 360,
		"script": {
			"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiExportData.lua"],
			"size": 6105,
			"sha256":
				"a35375701922bd2e465fea581e7ebb244951e17edf353aba6b1a9e32f1b02312",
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
		],
		"images": [
			{
				"segments": ["AmazingFeature", "resource", "images", "zhezhao.png"],
				"size": 12222,
				"sha256":
					"9a92283af41dbfd8b5cf78ca9650ece759e0283a87a7faeadb91dbd868ddf33a",
				"width": 1280,
				"height": 720,
			},
			{
				"segments": ["AmazingFeature", "resource", "images", "zhezhao2.png"],
				"size": 6733,
				"sha256":
					"eccede0447408feb9e9244e93f68a1c4cb4f41e7da77d24c42fbc4382f5cd602",
				"width": 1280,
				"height": 720,
			},
		],
	},
	{
		"family": "portrait-effect",
		"kind": "portrait-split",
		"effectId": "7546240909352947006",
		"name": "多重拖影",
		"resourceId": "7546240909352947006",
		"packageHash": "7a3d15fc7c3881ce630c6f5ef7960142",
		"category": "40521",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_intensity",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_horizontal_shift",
		"secondaryDefault": 0.2,
		"extraControls": [
			{
				"key": "effects_adjust_vertical_shift",
				"defaultValue": 0.2,
			},
			{
				"key": "effects_adjust_rotate",
				"defaultValue": 0.00277777777778,
			},
			{
				"key": "effects_adjust_number",
				"defaultValue": 0.05263157894737,
			},
		],
		"layout": "trails",
		"short": 360,
		"script": {
			"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiExportData.lua"],
			"size": 3718,
			"sha256":
				"72f3a89c6466410b0f3ad41879669ec4eea3de4ea77f316625ee144b10a77aab",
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
					"LumiClone",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"9c84984e6969dc2fa9b690bc4b231911.frag",
				],
				"size": 13262,
				"sha256":
					"23db4f92cc88803511cb69c80b1cbe542a2dbbc7be8de44d3816b50375604fab",
			},
		],
	},
] as const;
