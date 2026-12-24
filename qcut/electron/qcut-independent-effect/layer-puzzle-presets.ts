export const LAYER_PUZZLE_PRESETS = [
	{
		"family": "seek",
		"kind": "sliding-piece",
		"effectId": "7633775302975720729",
		"name": "拼图滑动",
		"resourceId": "7633775302975720729",
		"packageHash": "8ce4ced3265a1ede2b3449cbe8ccc8de",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_horizontal_shift",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_vertical_shift",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_texture",
				"defaultValue": 0.5,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiGaussianBlur/xshader/shaderLib/shaderGLES/fb87d49c516c36d90d1c3bd5cd8dfdc4.frag",
			"size": 4153,
			"sha256":
				"44c9b16e34754437997911f28b52bb2e5013e08cae27f0f8edbba2704ad0ec08",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiGaussianBlur/xshader/shaderLib/shaderGLES/3cdb1c4f5b7f78cd677e4d9e4208c2f6.frag",
				"size": 4189,
				"sha256":
					"e29ce68714d322f2caedddba9cab45e4e04f228da584af8273fb26e1d15dc9c7",
			},
			{
				"file":
					"AmazingFeature/effects/LumiDropShadow/xshader/shaderLib/shaderGLES/3a4c2ecfda72b27056295ae5f67c3d57.frag",
				"size": 828,
				"sha256":
					"e1b46384bcc0870ff00b261befdaddcb4d327d8f853aef6811d7d1f8e29e75a0",
			},
			{
				"file":
					"AmazingFeature/effects/LumiDropShadow/xshader/shaderLib/shaderGLES/0359cd355f216772ea59de935179c22b.frag",
				"size": 1907,
				"sha256":
					"683afd6c86d1631b74f7dee2e21a060ee2ad60e2f7ff8b12110d86167b3c852e",
			},
			{
				"file":
					"AmazingFeature/effects/LumiDropShadow/xshader/shaderLib/shaderGLES/cd574ffebb75f6bda1fc53d91bb6b9c5.frag",
				"size": 1507,
				"sha256":
					"4e15483188c56b02c50b1352c4a9fc0af69d6da5458fddb93a9a73da8f7007c7",
			},
			{
				"file":
					"AmazingFeature/effects/LumiAnimSeqLoadAndCrop/xshader/shaderLib/shaderGLES/eade43c2f1bac03288c074b3071433fe.frag",
				"size": 3669,
				"sha256":
					"cad2966ff735e42a7a8216d079ed833dd1f40764b1a19f39e2a711f038209109",
			},
			{
				"file":
					"AmazingFeature/effects/LumiLayer/xshader/shaderLib/shaderGLES/311011f458f3dd960d75dc31e1ae2f74.frag",
				"size": 7105,
				"sha256":
					"57b0d3a4fb4ccce838ee5209d16ffc75d46a796af745abe9e5f1a318d24374ed",
			},
		],
		"textures": [
			{
				"name": "pt.png",
				"file": "AmazingFeature/resource/images/pt.png",
				"size": 16295,
				"sha256":
					"27db82fc8005c99c350bcbd2ba3b10047a3e0c1dea70291e51f70eae3526bc18",
				"width": 1080,
				"height": 1080,
			},
			{
				"name": "defaultMask.png",
				"file": "AmazingFeature/effects/LumiDropShadow/image/defaultMask.png",
				"size": 2879,
				"sha256":
					"5c612000f9a22c4ae5a297121ff1205e8ff6696c361ae5bdf6a4a0e6da8be6ea",
				"width": 64,
				"height": 64,
			},
			{
				"name": "baidi.png",
				"file": "AmazingFeature/resource/images/baidi.png",
				"size": 6571,
				"sha256":
					"2e05f7c9b8a1e76b920c9eaa9cce09e2aaa9bfd8a55c5695f7aa3cbe714add34",
				"width": 1024,
				"height": 1024,
			},
		],
		"streams": [
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/hua",
						"prefix": "hua02_",
						"frames": 91,
						"width": 1024,
						"height": 512,
						"size": 547897,
						"sha256":
							"47100818eb3a4c65ff93568199efea4257b8e34fae4094a3e25aae048226008a",
						"digits": 5,
					},
				],
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 32648,
			"sha256":
				"727ec79ca80a77c9a2c458d50422482556c958764729d795d7b347eddf4e5552",
		},
	},
] as const;
