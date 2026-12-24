export const LAYER_TUNNEL_PRESETS = [
	{
		"family": "seek",
		"kind": "stitched-tunnel",
		"effectId": "7509781191529106724",
		"name": "拼接隧道",
		"resourceId": "7509781191529106724",
		"packageHash": "2a071b0681f2501f08bf92ba7f30060e",
		"category": "38510",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_rotate",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_background_animation",
				"defaultValue": 0.74996250187491,
			},
			{
				"key": "effects_adjust_vertical_shift",
				"defaultValue": 0.5,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/effects/Lumi3DShape/xshader/shaderLib/shaderGLES/696a636980391c744a6b195bdb817627.frag",
			"size": 1595,
			"sha256":
				"a0e32edea07188e96afa91b41d1600bd5bcb5c9167fcb7a735f01255ca2f4455",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiLayer/xshader/shaderLib/shaderGLES/311011f458f3dd960d75dc31e1ae2f74.frag",
				"size": 43233,
				"sha256":
					"046d08e29661630421ed8791452b73cec9460225ce784cf1e3ff462b6b39a9a1",
			},
		],
		"textures": [
			{
				"name": "Mask.png",
				"file": "AmazingFeature/resource/images/Mask.png",
				"size": 2532,
				"sha256":
					"f30433267c9aee28f44c615347f1854d6f775d9042cb036b4817ae5f3f9e49df",
				"width": 540,
				"height": 540,
			},
			{
				"name": "shadow.png",
				"file": "AmazingFeature/resource/images/shadow.png",
				"size": 25007,
				"sha256":
					"23ea97a0fbc7673f03238b656a142feeac26c5baea24e3131bf3cb5b6405b77c",
				"width": 540,
				"height": 540,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 4688,
			"sha256":
				"fec87a96d455ac9183627eac631fc541894409ce8680b04f9a6140d146612063",
		},
	},
] as const;
