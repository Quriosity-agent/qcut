export const LAYER_WHIRL_PRESETS = [
	{
		"family": "seek",
		"kind": "spin-tremor",
		"effectId": "7399494773301611791",
		"name": "旋转抖动",
		"resourceId": "7324315025558999602",
		"packageHash": "d3322b4f510c64f5ceadf9ac0027d467",
		"category": "7728",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_rotate",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_blur",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_luminance",
				"defaultValue": 0.5,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/845d61d9b311c84047eba89c305ca292/shaderGLES/b9b25bf7a869540c0b14372a9d9d998f.frag",
			"size": 2960,
			"sha256":
				"c5ee3558822e6a9db2541a2baa98c93e0376fd27f93a11562d4464101d2fd4b5",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/f4263d34665c04d77e6bb5173cfd134e/shaderGLES/bc3bf03b70ccf3bdf4aaa0556ad9fab1.frag",
				"size": 538,
				"sha256":
					"5f1f4c045727de9b15c7653956f63913c3dc9779456b0de5a0e18615ca0c2ab5",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/c82955288de8b83fb2b6359a04804335/shaderGLES/f4dd6bf701712cfc73bced0eab99c017.frag",
				"size": 1271,
				"sha256":
					"0a782fa4bcb2fa6ed38a1cba589f1bb291bdfe07574fa4b7ccfb420fd5b6550f",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/47fc4b98efe4a7dfbb5993995879857e/shaderGLES/86bf5ef86180089ea72c0564ea773095.frag",
				"size": 922,
				"sha256":
					"d810e3d7ebe835479150dcfcb3f4f026fa16f2a05151b806da5cd18122da1221",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/0f19549b689fa06d190011e5d647b16a/shaderGLES/9c3e7e0c53d73624a1052788732e0c7a.frag",
				"size": 2660,
				"sha256":
					"4066af04ee5b155da57ebf7943866f38b16d8cf6e1721a0ea36b7e5566f43a42",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/957de8b29b1027f548a67db9169b9ede/shaderGLES/60ec0b08bf2ba50f7d6f8817e338c1b5.frag",
				"size": 9472,
				"sha256":
					"1243ae750671dc78c0b639c66c1eddf56871278ffd5aade356fdfbff893ae36f",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/dbac0c6981821eee0183cef73d889c38/shaderGLES/7fc2116c9b907c67d9c4a98e9f3b6cae.frag",
				"size": 2092,
				"sha256":
					"5eab94039ed9ebc1e57bf7f93ec3a2003c598579a4c88bbf72f58825d903f36a",
			},
		],
		"textures": [],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 15374,
			"sha256":
				"623093ba64f7ff1cb5e31cbc8085d58bb9659dd03c848550c6e6bfb878419da5",
		},
		"streams": [
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/light",
						"prefix": "light_",
						"frames": 5,
						"width": 394,
						"height": 700,
						"size": 19940,
						"sha256":
							"348edaf98c88468f133e5814624406f62b755fae2496eb14127ee7ee6296e2f2",
						"digits": 3,
						"startIndex": 30,
					},
				],
				"rgbaAlpha": true,
			},
		],
	},
] as const;
