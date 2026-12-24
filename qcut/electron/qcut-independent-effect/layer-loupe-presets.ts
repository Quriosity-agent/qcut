export const LAYER_LOUPE_PRESETS = [
	{
		"family": "seek",
		"kind": "double-loupe",
		"effectId": "7632338768036433214",
		"name": "双圈放大镜",
		"resourceId": "7632338768036433214",
		"packageHash": "25f311f335a470ea3b84d20e8f18df5c",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_horizontal_shift",
		"secondaryDefault": 0.57142857142857,
		"extraControls": [
			{
				"key": "effects_adjust_vertical_shift",
				"defaultValue": 0.6,
			},
			{
				"key": "effects_adjust_size",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_blur",
				"defaultValue": 0,
			},
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 0.01768172888016,
			},
			{
				"key": "effects_adjust_background_animation",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_number",
				"defaultValue": 1,
			},
			{
				"key": "effects_adjust_range",
				"defaultValue": 1,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiAnimSeqLoadAndCrop/xshader/shaderLib/shaderGLES/eade43c2f1bac03288c074b3071433fe.frag",
			"size": 3669,
			"sha256":
				"cad2966ff735e42a7a8216d079ed833dd1f40764b1a19f39e2a711f038209109",
		},
		"stages": [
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
					"AmazingFeature/effects/LumiGaussianBlur/xshader/shaderLib/shaderGLES/fb87d49c516c36d90d1c3bd5cd8dfdc4.frag",
				"size": 4153,
				"sha256":
					"44c9b16e34754437997911f28b52bb2e5013e08cae27f0f8edbba2704ad0ec08",
			},
			{
				"file":
					"AmazingFeature/effects/LumiGaussianBlur/xshader/shaderLib/shaderGLES/3cdb1c4f5b7f78cd677e4d9e4208c2f6.frag",
				"size": 4189,
				"sha256":
					"e29ce68714d322f2caedddba9cab45e4e04f228da584af8273fb26e1d15dc9c7",
			},
		],
		"textures": [
			{
				"name": "loupe2.png",
				"file": "AmazingFeature/resource/images/loupe2.png",
				"size": 15067,
				"sha256":
					"ca078bfe6b6d905b973e9d1227289cd1ac8a81ae2f67274893df95414364ab75",
				"width": 1280,
				"height": 1280,
			},
			{
				"name": "target.png",
				"file": "AmazingFeature/resource/images/target.png",
				"size": 15221,
				"sha256":
					"190bfebbadb5a9e799e8f41e8b14baf936c8f2eea076d6709f36b0d8c11eb2c1",
				"width": 1280,
				"height": 1280,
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
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 19818,
			"sha256":
				"0265b76666bf6f5b0e937d060647b5ff9355f388a67f0e0f43ea3f275137ffc7",
		},
	},
] as const;
