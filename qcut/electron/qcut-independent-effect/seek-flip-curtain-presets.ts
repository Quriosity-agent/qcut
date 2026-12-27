export const SEEK_FLIP_CURTAIN = [
	{
		"family": "seek",
		"kind": "flip-curtain",
		"effectId": "7399490977666174248",
		"name": "翻转开幕",
		"resourceId": "7235902836188385852",
		"packageHash": "14b1a5c1d4ffdc20f87767724585dec8",
		"category": "7728",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.4,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0,
		"extraControls": [
			{
				"key": "effects_adjust_filter",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_color",
				"defaultValue": 0.1,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/e3092fde10f60ee8c36d24dc7991b3d3/shaderGLES/b3dcdc1da894c58966bac1807404acba.frag",
			"size": 2629,
			"sha256":
				"1c185e29a858d8e8acbd7580fe1071805a9bcdd25d227dfc389e6da8d4d9303d",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/6e387773af09ac77fa0d513bf5a29fe3/shaderGLES/a3006adeb46d67b25b3fb91451c945e2.frag",
				"size": 981,
				"sha256":
					"0415a5e0d19a24a01fbe4cf32d21b8b4e268e3ec743ee627f372efb09203fbac",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/6e47422bb1ba3d7233f28381ecbbd0ca/shaderGLES/bb07811010ef895b5f9969e3390eb314.frag",
				"size": 172,
				"sha256":
					"b00f70b1992f5b1891076db28ea2bf4c8a9f32a2d18da59391816f030088147d",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/eb222f5009c95f40adc57d6afec99d40/shaderGLES/aaeec2463c943b1041f394f6b71095f8.frag",
				"size": 154,
				"sha256":
					"bdbef23b8fcea2f7a0d1cdf8df39b5ede511b9a5dd9fd7f742b79d1dd28c55db",
			},
		],
		"textures": [
			{
				"file": "AmazingFeature/image/filter.png",
				"size": 157940,
				"sha256":
					"b44c8b4d645713c2eaa1c503aa20d0d518e72f3ea40b3c7214200304506ad226",
				"width": 512,
				"height": 512,
				"name": "u_lut",
			},
			{
				"file": "AmazingFeature/image/pattern.png",
				"size": 153,
				"sha256":
					"c2183adf727f52c567e8bab781098c0d31dc38d73ae8179f9a86c4a04df89c41",
				"width": 750,
				"height": 3,
				"name": "u_pattern",
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/src/AE.lua",
			"size": 237195,
			"sha256":
				"69d503b6e707440c27225370c6c16897f665d34eb609ee8e234d1f43afca8dda",
		},
	},
] as const;
