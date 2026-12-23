export const LAYER_DISTORTION_PRESETS = [
	{
		"family": "seek",
		"kind": "glass-reflection",
		"effectId": "7612582488925523262",
		"name": "玻璃反射",
		"resourceId": "7612582488925523262",
		"packageHash": "ec2d04c88203541a9d4d3289541b44be",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_luminance",
		"secondaryDefault": 0.5,
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiDisplacementMap/xshader/shaderLib/shaderGLES/c51583c9c5339655d5b0604dfc68eabc.frag",
			"size": 1902,
			"sha256":
				"f03b8813151e4a3470a8db4100aa48a0ba982b9fd40b1bc5043e7e684dc8b4fd",
		},
		"stages": [],
		"textures": [],
		"clips": [
			{
				"file": "AmazingFeature/resource/video/mask.mp4",
				"size": 216137,
				"sha256":
					"28765e08013182a13e89e41d4b2bf3f0a0779e2039f818b115872b85377188a8",
				"width": 910,
				"height": 512,
				"frames": 75,
				"fps": 25.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/deco.mp4",
				"size": 3997662,
				"sha256":
					"8fa02fce3bb132efa934ca664dc617d587efa1b001a89617746b580c12be28d3",
				"width": 2560,
				"height": 720,
				"frames": 75,
				"fps": 25.0,
				"packed": true,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 16449,
			"sha256":
				"64ada2d13e0e3be7a7b6d649e8942f2efb354a09b15b0984ed38f60356ca0d21",
		},
	},
	{
		"family": "seek",
		"kind": "prism-countdown",
		"effectId": "7579901679433157926",
		"name": "简约倒计时",
		"resourceId": "7579901679433157926",
		"packageHash": "afe2956a34689b56523c9c43d2ba030d",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiBCC_Prism/xshader/shaderLib/shaderGLES/bafaa0ad87de182eb87df42c43abae73.frag",
			"size": 4734,
			"sha256":
				"ef5921ce75d7f340cb27936fd6177ce6fb2407c1d8e9e4184c79873f42da20a6",
		},
		"stages": [],
		"textures": [],
		"clips": [
			{
				"file": "AmazingFeature/resource/video/xlz.mp4",
				"size": 49780,
				"sha256":
					"afd8e88b33caa08fbd895ca76af4c62bacd0a4e61e0e3be9f21426e809ace3c7",
				"width": 512,
				"height": 512,
				"frames": 90,
				"fps": 30.0,
				"packed": false,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 9732,
			"sha256":
				"02a764b97ff3c774e97dad3579c0f60813e900c914d123904c6a2b3c2b3f024f",
		},
	},
	{
		"family": "seek",
		"kind": "error-dialog",
		"effectId": "7645224750372965668",
		"name": "错误弹窗",
		"resourceId": "7645224750372965668",
		"packageHash": "e9bb4b80fc4c128654f33a6d0fa99dee",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiDisplacementMap/xshader/shaderLib/shaderGLES/c51583c9c5339655d5b0604dfc68eabc.frag",
			"size": 1902,
			"sha256":
				"f03b8813151e4a3470a8db4100aa48a0ba982b9fd40b1bc5043e7e684dc8b4fd",
		},
		"stages": [],
		"textures": [],
		"clips": [
			{
				"file": "AmazingFeature/resource/video/sp.mp4",
				"size": 744636,
				"sha256":
					"ccc608124c08f80c8390587e2f711b1b0859b9958bde7d30675efc7c6e7178e1",
				"width": 1080,
				"height": 1080,
				"frames": 89,
				// The last sample has a one-tick duration. The decoder still emits it on every lap.
				"playableFrames": 88,
				// Calibrated at every ambiguous step of the ten-subdivision remap.

				"fps": 29.907,
				"packed": false,
			},
		],
	},
	{
		"family": "seek",
		"kind": "paint-tint",
		"effectId": "7637081094667554072",
		"name": "色彩笔刷",
		"resourceId": "7637081094667554072",
		"packageHash": "bfe5909ebdf2359e769052a2bd8bf999",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.5,
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiTritone/xshader/shaderLib/shaderGLES/34e0d21ce57121217786d95a4ea964cb.frag",
			"size": 1503,
			"sha256":
				"5d4c5f6b7f65271ea754303257c6e314e202ca32c91f7273dcf79c3f2407bc00",
		},
		"stages": [],
		"textures": [],
		"clips": [
			{
				"file": "AmazingFeature/resource/video/1.mp4",
				"size": 262759,
				"sha256":
					"39c74ad4d4be77b65e6ca91640f241d61ff09443a791c8bbb8b65f44d887b987",
				"width": 338,
				"height": 600,
				"frames": 75,
				"fps": 25.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/2.mp4",
				"size": 302362,
				"sha256":
					"58c3b13f1a6fe9d9caedd620cd833776f26f0ddc6a8da4120571c6666ab45132",
				"width": 338,
				"height": 600,
				"frames": 75,
				"fps": 25.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/3.mp4",
				"size": 267117,
				"sha256":
					"b3ee5954ef61f992a7b899ecd02924a0fdc7771feb02e25b33e4e043f517d125",
				"width": 338,
				"height": 600,
				"frames": 75,
				"fps": 25.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/4.mp4",
				"size": 262792,
				"sha256":
					"a339af6c021b6a97f6fa34cfb10809b1d60a37c8d73b8095ff6788639361dac4",
				"width": 338,
				"height": 600,
				"frames": 75,
				"fps": 25.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/heng1.mp4",
				"size": 299682,
				"sha256":
					"b168b74eb9e73c34af9ac68a19f9688cff299a87cf777bd848bfcb597c52f06b",
				"width": 600,
				"height": 338,
				"frames": 76,
				"fps": 25.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/heng2.mp4",
				"size": 347674,
				"sha256":
					"c224889c7823e2ca4af82eef0cfbe57a7b24363137a706e107cb6cdb81daa215",
				"width": 600,
				"height": 338,
				"frames": 76,
				"fps": 25.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/heng3.mp4",
				"size": 305035,
				"sha256":
					"0203bc252733c85f72e285adff852bd44494f3cc996e47abb96b4d177317356c",
				"width": 600,
				"height": 338,
				"frames": 76,
				"fps": 25.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/heng4.mp4",
				"size": 299682,
				"sha256":
					"46e98cc4aff1bcdf36e802623cf8592eb855bc7e7e5707c5cbcd785c10be6b49",
				"width": 600,
				"height": 338,
				"frames": 76,
				"fps": 25.0,
				"packed": false,
			},
		],
	},
] as const;
