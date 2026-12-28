import type { PanelProfile } from "./face-panel.js";
export const PHOTO_FACE: PanelProfile = {
	"family": "face-prop",
	"kind": "face-panel",
	"layout": "photo",
	"effectId": "7399496140493720867",
	"name": "模拟拍照",
	"resourceId": "7349154734537708084",
	"packageHash": "6e335c94500b8f001cfb297b995266a1",
	"category": "7728",
	"vip": true,
	"defaultDurationMs": 3000,
	"requiresMatte": false,
	"streams": [],
	"slider": "effects_adjust_blur",
	"defaultValue": 0.1,
	"secondarySlider": "effects_adjust_range",
	"secondaryDefault": 0,
	"extraControls": [
		{
			"key": "effects_adjust_intensity",
			"defaultValue": 1,
		},
		{
			"key": "effects_adjust_texture",
			"defaultValue": 1,
		},
		{
			"key": "effects_adjust_speed",
			"defaultValue": 0.33,
		},
		{
			"key": "effects_adjust_size",
			"defaultValue": 0,
		},
	],
	"script": {
		"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiExportData.lua"],
		"size": 8044,
		"sha256":
			"d01b94a3888adc9232595229db87aa148bfa4bdb3484cdee31387e9fa97939c1",
	},
	"scripts": [
		{
			"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiManager.lua"],
			"size": 22622,
			"sha256":
				"e2746644988b52404bc118f16b2f67676321a02ea323ed2464cac86197a16978",
		},
	],
	"shaders": [
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"03dd8051e72cca59f4c3b0f2630e5dbf",
				"shaderGLES",
				"715c8f3d19f2cb56ee7924116306831d.frag",
			],
			"size": 695,
			"sha256":
				"6feb1be7f537987e6d228436f661e5bbba1881e96a3410576c22345b6b27b97d",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"d303631d8559b31a8f82797c9dfeb6f6",
				"shaderGLES",
				"d32efae032070090425809800456fab8.frag",
			],
			"size": 4511,
			"sha256":
				"a01db1451dcb82453374d6fd4589a77fc2144ac4adfbda1f0efebaa2b40844c4",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"673337d73a41a1d234fb6cf04d7e95d3",
				"shaderGLES",
				"82ae1222103a60b48c85248c5e8d8d48.frag",
			],
			"size": 1180,
			"sha256":
				"86d4212d5c81e6030ebb671932acd8f83ff551bfab1c45065816a1f474821a50",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"d9b0e4219ab251ac387f9838df1118eb",
				"shaderGLES",
				"abb274315742aacec2f6b92235715c97.frag",
			],
			"size": 894,
			"sha256":
				"d8a4a99bcc888ba7c65ba67614b4fb8155032851332a079c3ac73b6ae77db5a3",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"c9d4a1762c683a121c997495aaa6a9a6",
				"shaderGLES",
				"936499bdb29b73cb5239ca7fe1c255a1.frag",
			],
			"size": 1123,
			"sha256":
				"04a40190559f05994d17f86e1d26c6b4d53ba62b5317598b49f111a4f82fc590",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"07d8dd44eeac7cac8aec930e857bbd5b",
				"shaderGLES",
				"3d32de2c88118f75772a89bdfb7c058e.frag",
			],
			"size": 381,
			"sha256":
				"84160f3ff863b4737f6d1f5c7dc81b8b9db2b3e81edb2a7541cf24b421069c3a",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"01140487c602592e6e1de276be6cfe5c",
				"shaderGLES",
				"7dbc5bce5f79a2046d9ec984cd0fe9b9.frag",
			],
			"size": 9973,
			"sha256":
				"2071e109fdd60e13f69ebd6aff779bbdec38533de4b23d43f5e3c4c3bee82ea5",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"361f912423e9f933e547533d0ee3573b",
				"shaderGLES",
				"5b52552be28c4f41155f363b63356e86.frag",
			],
			"size": 784,
			"sha256":
				"1d2d091bb9d30a0fde846b1866322ac858ce0d2bd79a2b30a0b0620ccab2bc84",
		},
	],
	"images": [
		{
			"segments": ["AmazingFeature", "image", "mask_white_ae.png"],
			"size": 96330,
			"sha256":
				"6052dbd1c1a6a0d8cbad7694279714817f2b57e5039f3b6795000d0a615b4efd",
			"width": 960,
			"height": 960,
		},
		{
			"segments": ["AmazingFeature", "image", "1-1.png"],
			"size": 30651,
			"sha256":
				"dfb5a8bc4cc2899876c2ddf3d2c9c25706df054325f12d0e9807d429af7e5639",
			"width": 960,
			"height": 960,
		},
		{
			"segments": ["AmazingFeature", "image", "grid16_9.png"],
			"size": 20756,
			"sha256":
				"8104aa1927ef86b0d584de3f04d18ee4377cadc9ba9c98eedd65a43e86f69ff2",
			"width": 540,
			"height": 960,
		},
		{
			"segments": ["AmazingFeature", "image", "grid9_16.png"],
			"size": 17154,
			"sha256":
				"cb2603f1794bade699edac9f706ea244e3d84585679a7d436a70b1c4038c5de9",
			"width": 960,
			"height": 540,
		},
		{
			"segments": ["AmazingFeature", "image", "numUI_reverse.png"],
			"size": 19921,
			"sha256":
				"b3e1497184f9025a80b7593f02b61008de1e302155df0a087b1144f0debfc735",
			"width": 540,
			"height": 960,
		},
		{
			"segments": ["AmazingFeature", "resource", "images", "square.png"],
			"size": 2944,
			"sha256":
				"1aefd5ca2e3f5281aeac5d052e1ff09cc5c05716f5819431ef98e46d3aec2d64",
			"width": 326,
			"height": 326,
		},
	],
};
