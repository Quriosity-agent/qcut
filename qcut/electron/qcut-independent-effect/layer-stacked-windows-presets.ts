export const LAYER_STACKED_WINDOWS_PRESETS = [
	{
		"family": "seek",
		"kind": "stacked-windows",
		"effectId": "7652942393842470168",
		"name": "窗口叠层",
		"resourceId": "7652942393842470168",
		"packageHash": "37f3c4a964523e649d34248cd31baa48",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiAnimSeqLayout/xshader/shaderLib/shaderGLES/3c682a541b1c5e202449056749906f70.frag",
			"size": 4597,
			"sha256":
				"52e00a476081113b84884dd3e0c6644ed2e02989789c427e78cc329ee3b2f1de",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiLayer/xshader/shaderLib/shaderGLES/311011f458f3dd960d75dc31e1ae2f74.frag",
				"size": 7105,
				"sha256":
					"57b0d3a4fb4ccce838ee5209d16ffc75d46a796af745abe9e5f1a318d24374ed",
			},
		],
		"textures": [],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 7401,
			"sha256":
				"b39c96fab30b618500c13da121f2c05594321c6341904f0412d5d6a1bd2c3623",
		},
	},
] as const;
