export const LAYER_REVEAL_PRESETS = [
	{
		"family": "seek",
		"kind": "glitch-countdown",
		"effectId": "7580250099721424153",
		"name": "故障倒计时",
		"resourceId": "7580250099721424153",
		"packageHash": "de37bb1d6fe8163b006393deec713bf6",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.44444444444444,
		"secondarySlider": "effects_adjust_blur",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_size",
				"defaultValue": 0.5,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiDirectionalBlurs/xshader/shaderLib/shaderGLES/055a9fb689e266e9355cbb5563ef4324.frag",
			"size": 4385,
			"sha256":
				"1da1713995197fd367ceac1eda967822e8589558e1486d99017ea2e264f98d11",
		},
		"stages": [],
		"textures": [],
		"streams": [
			{
				"fps": 24,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/number2",
						"prefix": "number2_",
						"frames": 36,
						"width": 650,
						"height": 880,
						"size": 1831424,
						"sha256":
							"115f6032ab86f4ef59da6c380b9618919c1b261bba3fe5b860415f81c5695b92",
						"digits": 5,
					},
				],
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 19678,
			"sha256":
				"26ec2086eff52916850f5b6c1ca120c2e956e9273f853a21e2df16d5d4a4ec18",
		},
	},
	{
		"family": "seek",
		"kind": "steam-wipe",
		"effectId": "7646822919888178457",
		"name": "擦除雾气",
		"resourceId": "7646822919888178457",
		"packageHash": "9a5937e26ee6524175314dfb8e771e26",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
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
		],
		"textures": [],
		"clips": [
			{
				"file": "AmazingFeature/resource/video/1111.mp4",
				"size": 1123908,
				"sha256":
					"42c376231883fdb6623366581b79ef5ddb9861893047e0873bb3a7c542ed3244",
				"width": 512,
				"height": 512,
				"frames": 84,
				"fps": 30.0,
				"packed": false,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 23698,
			"sha256":
				"dd04cdeb85c3ab2f3de4cbfe7aafeec4eb0843b634e7593f930b2632b2567651",
		},
	},
] as const;
