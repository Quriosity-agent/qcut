export const LAYER_STUTTER_PRESETS = [
	{
		"family": "seek",
		"kind": "glitch-hold",
		"effectId": "7637496228133047614",
		"name": "故障抽帧",
		"resourceId": "7637496228133047614",
		"packageHash": "a43fc6a8d35bd7e05cd2119079f06937",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiTurbulentNoise/xshader/shaderLib/shaderGLES/b91232ed444bc89f4dfee8d71e580f0d.frag",
			"size": 8254,
			"sha256":
				"3c643b18ea1f0e95f1964ad9353344da3f1f9092928910fcc8b8ee7dc3bf5e3d",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiTurbulentNoise/xshader/shaderLib/shaderGLES/df6e9fc17c000411f7fce1ee5dfdfe59.frag",
				"size": 183,
				"sha256":
					"cf3be44771d4a382572c6264633e61281797208a003025e7bd8d113d6ff9b14a",
			},
			{
				"file":
					"AmazingFeature/effects/LumiFlicker/xshader/shaderLib/shaderGLES/d22287482e11da29b0a46a3a83c7ecc5.frag",
				"size": 4091,
				"sha256":
					"d67b8db768d1bfd44ae047bd5d60f81109cfc7357ae12ef507bc6727f45e980e",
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
					"AmazingFeature/effects/LumiDisplacementMap/xshader/shaderLib/shaderGLES/c51583c9c5339655d5b0604dfc68eabc.frag",
				"size": 1902,
				"sha256":
					"f03b8813151e4a3470a8db4100aa48a0ba982b9fd40b1bc5043e7e684dc8b4fd",
			},
			{
				"file":
					"AmazingFeature/effects/LumiNegative/xshader/shaderLib/shaderGLES/f8bad9a13e838dad0d02dc41da191ddd.frag",
				"size": 545,
				"sha256":
					"3dd61d1c70ce61e561250c342ce89dafe96ab0678365e8ee61d0d93117d8c8e6",
			},
		],
		"textures": [
			{
				"name": "1.png",
				"file": "AmazingFeature/resource/images/1.png",
				"size": 21320,
				"sha256":
					"5669f5c7dc6bb23a787f0ce5e1a4f4450010574153f0d3b3a3131dd222581a6a",
				"width": 1080,
				"height": 900,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 53230,
			"sha256":
				"7e80fe0460c77f63a62f2d4f222ad586c2300f90a211d8aba80ec4cfeca8bd0f",
		},
	},
] as const;
