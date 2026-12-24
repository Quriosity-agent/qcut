export const LAYER_WIPE_PRESETS = [
	{
		"family": "seek",
		"kind": "haze-wipe",
		"effectId": "7615827069112569150",
		"name": "模糊擦除",
		"resourceId": "7615827069112569150",
		"packageHash": "32a1575894b779e51c9dde57e8f4745f",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiLinearWipe/xshader/shaderLib/shaderGLES/31519c54e18c74f8dc7d3ec06155b936.frag",
			"size": 802,
			"sha256":
				"17e4d1dee9aca657a9440f72ad433b4d772d6e34a32072bc0adb80bf186c156f",
		},
		"stages": [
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
			{
				"file":
					"AmazingFeature/effects/LumiSoftGlow/xshader/shaderLib/shaderGLES/b7dd94c79e88030e9e7a71fc42b92d17.frag",
				"size": 3017,
				"sha256":
					"25dd62452063b1724f8c066f24de03feebef82f7c5ef1d49e3c129fa48e799eb",
			},
			{
				"file":
					"AmazingFeature/effects/LumiSoftGlow/xshader/shaderLib/shaderGLES/0c8060323b87d6925c803844c07aa00c.frag",
				"size": 1346,
				"sha256":
					"56030a38f6dfe5cb1af158aaf2c407a8563da7fad3c16ed7ec5bd9ece2426c00",
			},
			{
				"file":
					"AmazingFeature/effects/LumiSoftGlow/xshader/shaderLib/shaderGLES/90bd4522df84fe599ccf0f28bf33c613.frag",
				"size": 1499,
				"sha256":
					"a728d86ad82788903bfcd915bb2f1475f8468e8b3bef5f18541f7e00a3b3af4f",
			},
			{
				"file":
					"AmazingFeature/effects/LumiSoftGlow/xshader/shaderLib/shaderGLES/2330c4862f21d11128f50efd5c826885.frag",
				"size": 881,
				"sha256":
					"5f41893d1138b247aa1d56da712debdb3700a4fe1a325df5fba385b241b63336",
			},
		],
		"textures": [],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 8746,
			"sha256":
				"c80ae098cf32b3f16e75464361100dd3b3d8a2bae671152d334f7e7c13f7d75f",
		},
	},
	{
		"family": "seek",
		"kind": "ramped-wipe",
		"effectId": "7651210437165600062",
		"name": "变速擦除",
		"resourceId": "7651210437165600062",
		"packageHash": "2f3c2b60f2b361eedd1809a026266f28",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_blur",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_texture",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_rotate",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_background_animation",
				"defaultValue": 0,
			},
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 1,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiLinearWipe/xshader/shaderLib/shaderGLES/31519c54e18c74f8dc7d3ec06155b936.frag",
			"size": 802,
			"sha256":
				"17e4d1dee9aca657a9440f72ad433b4d772d6e34a32072bc0adb80bf186c156f",
		},
		"stages": [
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
		],
		"textures": [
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
			"size": 4487,
			"sha256":
				"33df52315442e96eaa3d4ec8c076c98dd168036a7778c72370ee2263a8aacf17",
		},
	},
	{
		"family": "seek",
		"kind": "slide-strip",
		"effectId": "7547252547468217625",
		"name": "横向滑片",
		"resourceId": "7547252547468217625",
		"packageHash": "4811a8e446b540ae931c1c2dfb242b33",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_filter",
		"secondaryDefault": 0.3,
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiLinearWipe/xshader/shaderLib/shaderGLES/31519c54e18c74f8dc7d3ec06155b936.frag",
			"size": 802,
			"sha256":
				"17e4d1dee9aca657a9440f72ad433b4d772d6e34a32072bc0adb80bf186c156f",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiSaturation/xshader/shaderLib/shaderGLES/e2647663d9a4d2e4272be5df1b56c8c3.frag",
				"size": 606,
				"sha256":
					"774ebaf8b2b3191ee66deda1fa3824d51f95eb1579727b25d8f42cd36c7321d1",
			},
			{
				"file":
					"AmazingFeature/effects/LumiBCC_Prism/xshader/shaderLib/shaderGLES/bafaa0ad87de182eb87df42c43abae73.frag",
				"size": 4734,
				"sha256":
					"ef5921ce75d7f340cb27936fd6177ce6fb2407c1d8e9e4184c79873f42da20a6",
			},
			{
				"file":
					"AmazingFeature/effects/LumiBrightness/xshader/shaderLib/shaderGLES/e787ef5473113ce6d76b810cb801dfea.frag",
				"size": 743,
				"sha256":
					"94d8e0cf2eb5402b62e26ff493e11f9f610511d38aa9d9401b672805ce32a2bf",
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
		],
		"textures": [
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
				"name": "biankuang.png",
				"file": "AmazingFeature/resource/images/biankuang.png",
				"size": 5311,
				"sha256":
					"3b28503313e81c9f52ef103a263bcd34f46a3a81cfb76797683ecbdc7fb80992",
				"width": 1280,
				"height": 720,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 11322,
			"sha256":
				"ee7dcf3be6d9ed300c294786ae8f7fb6f4e9754544f6a051fc906b07836baacc",
		},
	},
	{
		"family": "seek",
		"kind": "rotating-strip",
		"effectId": "7632279954599791934",
		"name": "滑片旋转",
		"resourceId": "7632279954599791934",
		"packageHash": "16ae5f7a4051c2ded80a7eb2ef95016d",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiLinearWipe/xshader/shaderLib/shaderGLES/31519c54e18c74f8dc7d3ec06155b936.frag",
			"size": 802,
			"sha256":
				"17e4d1dee9aca657a9440f72ad433b4d772d6e34a32072bc0adb80bf186c156f",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiTritone/xshader/shaderLib/shaderGLES/34e0d21ce57121217786d95a4ea964cb.frag",
				"size": 1503,
				"sha256":
					"5d4c5f6b7f65271ea754303257c6e314e202ca32c91f7273dcf79c3f2407bc00",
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
					"AmazingFeature/effects/LumiFXAA/xshader/shaderLib/shaderGLES/376d1e43ef10ad0cb092fe7e5d9e6b98.frag",
				"size": 9671,
				"sha256":
					"d97459c7aeaf6ca5e737ebe9ce69b7e98fc3293e753000e12482036dd2e10126",
			},
			{
				"file":
					"AmazingFeature/effects/LumiFXAA/xshader/shaderLib/shaderGLES/92a7fd7373fbc881f34298a831d33388.frag",
				"size": 179,
				"sha256":
					"ea1a765ebd50bc98aea4f3b07014e8977132dee1920dc9235165ba6744f25890",
			},
		],
		"textures": [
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
			"size": 16024,
			"sha256":
				"09788122c6a7486033a208b5015cad298cc8959ffe3890541cdf87495b574500",
		},
	},
] as const;
