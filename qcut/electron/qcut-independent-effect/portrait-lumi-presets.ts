import { PORTRAIT_COINS } from "./portrait-coin-presets.js";
import { PORTRAIT_BACKGROUNDS } from "./portrait-background-presets.js";
import { PORTRAIT_PAPER_CUT } from "./portrait-paper-cut-presets.js";
import { PORTRAIT_MARKS } from "./portrait-mark-presets.js";
import { PORTRAIT_WEATHER } from "./portrait-weather-presets.js";
export const PORTRAIT_LUMI = [
	{
		"name": "祝福环绕",
		"effectId": "7582156381550038326",
		"resourceId": "7582156381550038326",
		"packageHash": "fcab58385cb9aab63bc00ae8d893e612",
		"family": "portrait-effect",
		"vip": true,
		"requiresMatte": true,
		"kind": "portrait-lumi",
		"category": "5913750",
		"slider": "effects_adjust_background_animation",
		"defaultValue": 0.5,
		"script": {
			"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiExportData.lua"],
			"size": 20970,
			"sha256":
				"b487d34cbe0b4241e7103988438445ae7b43e8a02e5bb0fc32c77f97faf571b6",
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
					"LumiMatting",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"6a8de096526b8154d71ef15498ec8610.frag",
				],
				"size": 424,
				"sha256":
					"ed405a0d9d099d9a41730d9c5330d7a44d0af5d7a3a9b91d3093f1f577b1ee6c",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiLayer",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"311011f458f3dd960d75dc31e1ae2f74.frag",
				],
				"size": 7108,
				"sha256":
					"b9f65c4ecb70879133f75275287b1cab2b0e114f562679b0cc75ae4b805a4a23",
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
		"clips": [
			{
				"file": "AmazingFeature/resource/video/shufashanga.mp4",
				"size": 2254907,
				"sha256":
					"1a0f82146fc39a9e11b651a3f8912ed3e4e18927783d09806b6bc03f0445a539",
				"width": 1000,
				"height": 500,
				"fps": 30.0,
				"frames": 180,
				"packed": true,
			},
			{
				"file": "AmazingFeature/resource/video/suishan.mp4",
				"size": 1502471,
				"sha256":
					"2cc973a76b3de33c68b2809a8783424e43c8ebaf17b5db0735178382f26c298c",
				"width": 500,
				"height": 500,
				"fps": 30.0,
				"frames": 180,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/shufaxiaa.mp4",
				"size": 2305868,
				"sha256":
					"3767b42c5c88b6e7d45468a8c3cc505042ababbe334398d3274a8d40a5f18a83",
				"width": 1000,
				"height": 500,
				"fps": 30.0,
				"frames": 180,
				"packed": true,
			},
		],
		"images": [],
		"layout": "calligraphy",
		"streams": [],
	},
	{
		"name": "重点介绍",
		"effectId": "7652751988324699416",
		"resourceId": "7652751988324699416",
		"packageHash": "73f94eebef0d85431a817e1e8c98cf5c",
		"family": "portrait-effect",
		"vip": true,
		"requiresMatte": true,
		"kind": "portrait-lumi",
		"category": "39654",
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"script": {
			"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiExportData.lua"],
			"size": 28082,
			"sha256":
				"c33b369fe854fb08318ef3813d6d544bcf509c922001caeaa4aae889b8e0d50d",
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
					"LumiMatting",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"6a8de096526b8154d71ef15498ec8610.frag",
				],
				"size": 424,
				"sha256":
					"ed405a0d9d099d9a41730d9c5330d7a44d0af5d7a3a9b91d3093f1f577b1ee6c",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiLayer",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"311011f458f3dd960d75dc31e1ae2f74.frag",
				],
				"size": 7105,
				"sha256":
					"57b0d3a4fb4ccce838ee5209d16ffc75d46a796af745abe9e5f1a318d24374ed",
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
		"clips": [
			{
				"file": "AmazingFeature/resource/video/deco.mp4",
				"size": 283345,
				"sha256":
					"2125212bd99156d02d27a661e1d35b38483d428fb61b846f9209aaedb40f4ebe",
				"width": 1080,
				"height": 540,
				"fps": 30.0,
				"frames": 39,
				"packed": true,
			},
		],
		"images": [],
		"layout": "spotlight",
		"streams": [],
	},
	{
		"name": "层层幕布",
		"effectId": "7584353305967529252",
		"resourceId": "7584353305967529252",
		"packageHash": "f7f75a206c66bf713b74d419dad21a0a",
		"family": "portrait-effect",
		"vip": true,
		"requiresMatte": true,
		"kind": "portrait-lumi",
		"category": "5913750",
		"slider": "effects_adjust_background_animation",
		"defaultValue": 0.5,
		"script": {
			"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiExportData.lua"],
			"size": 16411,
			"sha256":
				"0a708868f3d559e81d51feb6c77af446ef33942c0919b1b65ee72c9cbc53c207",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiExposure",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"67c37d63b6641470e23746fa4ea19d70.frag",
				],
				"size": 1584,
				"sha256":
					"fc454c49d1062b25b97d24ff533183c95542b70c9aa4f9d77ca4bf217b008658",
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
					"LumiMatting",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"6a8de096526b8154d71ef15498ec8610.frag",
				],
				"size": 424,
				"sha256":
					"ed405a0d9d099d9a41730d9c5330d7a44d0af5d7a3a9b91d3093f1f577b1ee6c",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiLayer",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"311011f458f3dd960d75dc31e1ae2f74.frag",
				],
				"size": 6865,
				"sha256":
					"646faaa8a9f9ab12466203bf86b0a9360f383c8be40818f369280128d27be70c",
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
		"clips": [
			{
				"file": "AmazingFeature/resource/video/shang_mp4.mp4",
				"size": 1104258,
				"sha256":
					"3ec817480b621736c0c7a9db5f53fd66686933e65dd9dc2e43e713742d50ef0e",
				"width": 1000,
				"height": 500,
				"fps": 30.0,
				"frames": 90,
				"packed": true,
			},
			{
				"file": "AmazingFeature/resource/video/xia_mp4_1.mp4",
				"size": 1251476,
				"sha256":
					"5f2cad0de5872b8dac93e9430ef07d1626dfec5b720534f6121262e33109673c",
				"width": 1000,
				"height": 500,
				"fps": 30.0,
				"frames": 90,
				"packed": true,
			},
		],
		"images": [],
		"layout": "curtains",
		"streams": [],
	},
	{
		"name": "爆炸火焰",
		"effectId": "7511637376448351550",
		"resourceId": "7511637376448351550",
		"packageHash": "e39f66e21d36da25a0e5793950fd0002",
		"family": "portrait-effect",
		"vip": true,
		"requiresMatte": true,
		"kind": "portrait-lumi",
		"category": "7734",
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_horizontal_shift",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_vertical_shift",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_size",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 0.5,
			},
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiExportData.lua"],
			"size": 20179,
			"sha256":
				"170cc0dc214189f0a584af03875a239dae2d7e841094c84afcba077dbbbcf5c5",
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
				"size": 3083,
				"sha256":
					"0322e9fd6366a04f5ac53378e55cf6666559160f6fb4c3271189b6699d6e698b",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiMatting",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"6a8de096526b8154d71ef15498ec8610.frag",
				],
				"size": 424,
				"sha256":
					"ed405a0d9d099d9a41730d9c5330d7a44d0af5d7a3a9b91d3093f1f577b1ee6c",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiLayer",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"311011f458f3dd960d75dc31e1ae2f74.frag",
				],
				"size": 43233,
				"sha256":
					"046d08e29661630421ed8791452b73cec9460225ce784cf1e3ff462b6b39a9a1",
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
				"size": 3694,
				"sha256":
					"c6234921ff63b614de29afe2fbe8e873b1997b1fa50b88b32147246331961de7",
			},
		],
		"clips": [],
		"images": [],
		"layout": "fire",
		"streams": [
			{
				"fps": 16,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/huoyan2",
						"prefix": "huoyan2_",
						"startIndex": 0,
						"digits": 5,
						"frames": 48,
						"width": 720,
						"height": 720,
						"size": 7185236,
						"sha256":
							"8f3e3477e772ef0133babb6f7ea0c23e49e54eef4ec69ccea57e094e6d667932",
					},
				],
			},
		],
	},
	{
		"name": "大字祝福",
		"effectId": "7460114522687278348",
		"resourceId": "7460730608377926195",
		"packageHash": "c1e66f467f49c72e96c416b90246e72f",
		"family": "portrait-effect",
		"vip": true,
		"requiresMatte": true,
		"kind": "portrait-lumi",
		"category": "7729",
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"script": {
			"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiExportData.lua"],
			"size": 25685,
			"sha256":
				"344539b7a24211f2034116c9413b4350d8766ed58a03f1bd1f64e9b281db5765",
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
				"size": 1310,
				"sha256":
					"35c725ec8761761abb7439cde23b97063126d4d55b674152187f309bf436d030",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiMatting",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"6a8de096526b8154d71ef15498ec8610.frag",
				],
				"size": 424,
				"sha256":
					"ed405a0d9d099d9a41730d9c5330d7a44d0af5d7a3a9b91d3093f1f577b1ee6c",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiLayer",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"311011f458f3dd960d75dc31e1ae2f74.frag",
				],
				"size": 43233,
				"sha256":
					"046d08e29661630421ed8791452b73cec9460225ce784cf1e3ff462b6b39a9a1",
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
				"size": 3694,
				"sha256":
					"c6234921ff63b614de29afe2fbe8e873b1997b1fa50b88b32147246331961de7",
			},
		],
		"clips": [],
		"images": [],
		"layout": "wishes",
		"streams": [
			{
				"fps": 16,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/bg-h",
						"prefix": "bg-h",
						"startIndex": 0,
						"digits": 3,
						"frames": 48,
						"width": 500,
						"height": 500,
						"size": 1091949,
						"sha256":
							"22e8ad4d3b3e2d1673c2fcb63da8fde16cc5a84b7197e545199eaf1175073bcb",
					},
				],
				"rgbaAlpha": true,
			},
			{
				"fps": 16,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/bg-q",
						"prefix": "bg-q_",
						"startIndex": 0,
						"digits": 3,
						"frames": 48,
						"width": 500,
						"height": 500,
						"size": 688319,
						"sha256":
							"71d7365ef72503ca72700b2400a5a0018ad4f77ab0992b2f180e38edbdc1ea27",
					},
				],
				"rgbaAlpha": true,
			},
			{
				"fps": 6,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/bg-zy",
						"prefix": "bg-zy_",
						"startIndex": 0,
						"digits": 3,
						"frames": 6,
						"width": 500,
						"height": 500,
						"size": 146717,
						"sha256":
							"44437cd960043560d0e6d12864f0b7acd4569395619f459d724799e0649c7221",
					},
				],
				"rgbaAlpha": true,
			},
			{
				"fps": 6,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/bg-zz",
						"prefix": "bg-zz_",
						"startIndex": 0,
						"digits": 3,
						"frames": 6,
						"width": 500,
						"height": 500,
						"size": 147822,
						"sha256":
							"8deadca8776b7f0e2b7624a39ecdfaeb93edebdabc06bd3c8c26fa9c41263952",
					},
				],
				"rgbaAlpha": true,
			},
		],
	},
	{
		"family": "portrait-effect",
		"kind": "portrait-lumi",
		"effectId": "7463437625777459721",
		"name": "玫瑰冲屏",
		"resourceId": "7463437625777459721",
		"packageHash": "9909e3be25c7759aff9131551e92dc01",
		"category": "39654",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0,
		"extraControls": [
			{ "key": "effects_adjust_background_animation", "defaultValue": 1 },
		],
		"layout": "roses",
		"script": {
			"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiExportData.lua"],
			"size": 21041,
			"sha256":
				"708890bdf467e64d77dc504d30c803b6669a994c45c16a9073399427905b868b",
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
				"size": 251,
				"sha256":
					"bb0660c0c4f05b67307d9b27fd0f583a8a5d2b51cf59f198323f5fd6ffa52026",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiMatting",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"6a8de096526b8154d71ef15498ec8610.frag",
				],
				"size": 424,
				"sha256":
					"ed405a0d9d099d9a41730d9c5330d7a44d0af5d7a3a9b91d3093f1f577b1ee6c",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiLayer",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"311011f458f3dd960d75dc31e1ae2f74.frag",
				],
				"size": 1304,
				"sha256":
					"3e745d4517a3ade3f875cd7a9cedd058c5ff12dce56734d6fb69849d30fc1f6a",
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
				"size": 1422,
				"sha256":
					"f872dccc3750ac120fe8b1fbb4a668369573e79b39500cef7d7c643703832768",
			},
		],
		"clips": [],
		"images": [],
		"streams": [
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/kira",
						"prefix": "kira_",
						"digits": 5,
						"width": 360,
						"height": 640,
						"frames": 90,
						"size": 2023051,
						"sha256":
							"94759cd4a4d885d71d2710a614a669e95804361159a6a0fe678512c31aaa3c59",
					},
				],
				"uniformTiles": true,
				"paletteAlpha": true,
			},
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/bgOut",
						"prefix": "bg_",
						"digits": 5,
						"width": 800,
						"height": 800,
						"frames": 90,
						"size": 2707551,
						"sha256":
							"8bb1d4fdf1d1f729478a8deb076279c83e94f37b05a9fa8b8219614681c55750",
					},
				],
				"paletteAlpha": true,
			},
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/fnout",
						"prefix": "fn_",
						"digits": 5,
						"width": 800,
						"height": 800,
						"frames": 90,
						"size": 3854586,
						"sha256":
							"55bd72b166cf954a172747a004999a0aa85327c337b3c07a3902bb00737b4453",
					},
				],
				"uniformTiles": true,
				"rgbaAlpha": true,
			},
		],
	},
	{
		"family": "portrait-effect",
		"kind": "portrait-lumi",
		"effectId": "7449588013115380251",
		"name": "西海岸涂鸦",
		"resourceId": "7449588013115380251",
		"packageHash": "cd245412884199a350400bffdb8a6ea8",
		"category": "5913750",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "",
		"defaultValue": 0,
		"layout": "grunge",
		"script": {
			"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiExportData.lua"],
			"size": 18058,
			"sha256":
				"d145af91bcc3e23e0eac65654812a60e7cfb6faf823b18818e6a070e056379a0",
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
				"size": 1310,
				"sha256":
					"35c725ec8761761abb7439cde23b97063126d4d55b674152187f309bf436d030",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiMatting",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"6a8de096526b8154d71ef15498ec8610.frag",
				],
				"size": 424,
				"sha256":
					"ed405a0d9d099d9a41730d9c5330d7a44d0af5d7a3a9b91d3093f1f577b1ee6c",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiLayer",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"311011f458f3dd960d75dc31e1ae2f74.frag",
				],
				"size": 43233,
				"sha256":
					"046d08e29661630421ed8791452b73cec9460225ce784cf1e3ff462b6b39a9a1",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiAnimSeqLoadAndCropDeprecated",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"5bc36e1f804b8ce42925831547ddc7a0.frag",
				],
				"size": 3694,
				"sha256":
					"c6234921ff63b614de29afe2fbe8e873b1997b1fa50b88b32147246331961de7",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiPosterize",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"eab6cbb6c6c4d4dca7b7e09654054017.frag",
				],
				"size": 506,
				"sha256":
					"ddef19b44f3ef754458b1617498008d35e318e2d0e7629dd855443ca1a4d54ee",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiChromaticAberration",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"28ca007346d7379f4aebbb10fc2fa522.frag",
				],
				"size": 513,
				"sha256":
					"bba6e635b5425cddea85146d3616fffc735e337fc1a82a7be5ecf7fab43656b0",
			},
		],
		"clips": [
			{
				"file": "AmazingFeature/resource/video/grunge-alpha-fix_4.mp4",
				"size": 3806742,
				"sha256":
					"61af2cbf74fffc43893d6ad4a5fdc7c440bb5c0ccf5dd04d70b1465d1d2ef76f",
				"width": 1400,
				"height": 700,
				"fps": 25.0,
				"frames": 75,
				"packed": true,
			},
		],
		"images": [],
		"streams": [],
	},
	...PORTRAIT_WEATHER,
	...PORTRAIT_MARKS,
	...PORTRAIT_PAPER_CUT,
	...PORTRAIT_BACKGROUNDS,
	...PORTRAIT_COINS,
] as const;
