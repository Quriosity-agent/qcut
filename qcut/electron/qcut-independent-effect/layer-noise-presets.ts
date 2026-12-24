export const LAYER_NOISE_PRESETS = [
	{
		"family": "seek",
		"kind": "glitch-color-three",
		"effectId": "7627122494419553561",
		"name": "色差故障Ⅲ",
		"resourceId": "7627122494419553561",
		"packageHash": "884fba5894c64ae9e9cb8f84814d38d3",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiChromaticAberration/xshader/shaderLib/shaderGLES/28ca007346d7379f4aebbb10fc2fa522.frag",
			"size": 513,
			"sha256":
				"bba6e635b5425cddea85146d3616fffc735e337fc1a82a7be5ecf7fab43656b0",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiTurbulentNoise/xshader/shaderLib/shaderGLES/b91232ed444bc89f4dfee8d71e580f0d.frag",
				"size": 8254,
				"sha256":
					"3c643b18ea1f0e95f1964ad9353344da3f1f9092928910fcc8b8ee7dc3bf5e3d",
			},
			{
				"file":
					"AmazingFeature/effects/LumiTurbulentNoise/xshader/shaderLib/shaderGLES/df6e9fc17c000411f7fce1ee5dfdfe59.frag",
				"size": 183,
				"sha256":
					"cf3be44771d4a382572c6264633e61281797208a003025e7bd8d113d6ff9b14a",
			},
			{
				"file":
					"AmazingFeature/effects/LumiDisplacementMap/xshader/shaderLib/shaderGLES/c51583c9c5339655d5b0604dfc68eabc.frag",
				"size": 1902,
				"sha256":
					"f03b8813151e4a3470a8db4100aa48a0ba982b9fd40b1bc5043e7e684dc8b4fd",
			},
		],
		"textures": [],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 12826,
			"sha256":
				"db5573ea08452cf5eff85c724957bbbfcd4193137f3d6ff5f646c65f8d866309",
		},
	},
] as const;
