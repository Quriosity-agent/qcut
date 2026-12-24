export const LAYER_OVERLAP_PRESETS = [
	{
		"family": "seek",
		"kind": "overlap-photos",
		"effectId": "7576595829763525950",
		"name": "重叠照片",
		"resourceId": "7576595829763525950",
		"packageHash": "4ec25a076e807539bff51785d016143a",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0.5,
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiLayer/xshader/shaderLib/shaderGLES/311011f458f3dd960d75dc31e1ae2f74.frag",
			"size": 7334,
			"sha256":
				"3798b122faaff90c82b9f8381215396dee93a562dbefdaba0d9cbfb03bccda8f",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiExposure/xshader/shaderLib/shaderGLES/67c37d63b6641470e23746fa4ea19d70.frag",
				"size": 1584,
				"sha256":
					"fc454c49d1062b25b97d24ff533183c95542b70c9aa4f9d77ca4bf217b008658",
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
				"name": "01.jpg",
				"file": "AmazingFeature/resource/images/01.jpg",
				"size": 26351,
				"sha256":
					"062f692511899df77acfe437c1bf34fd28b815b30723aabd9cd5a93e7aa06250",
				"width": 512,
				"height": 512,
			},
			{
				"name": "02.png",
				"file": "AmazingFeature/resource/images/02.png",
				"size": 5906,
				"sha256":
					"a1dde5c8ee0a828e484aebde809beec084540b18f4df206f25ef84e9ed5d18aa",
				"width": 800,
				"height": 800,
			},
			{
				"name": "04.png",
				"file": "AmazingFeature/resource/images/04.png",
				"size": 14951,
				"sha256":
					"83e1a37d6bbd392e4e13c99402f6534f105e35c1b6b6574454f96574e09e61c7",
				"width": 800,
				"height": 800,
			},
			{
				"name": "03.png",
				"file": "AmazingFeature/resource/images/03.png",
				"size": 21558,
				"sha256":
					"0bb6c3e395da642696ce5a576857d6c343dc4441ab8a538a5d872ac93947b3d0",
				"width": 800,
				"height": 800,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 89543,
			"sha256":
				"d9c51a3c35f429de9a9c4ec8bcd994a4182dd3240ca72acf1e6c41cc852f6087",
		},
	},
] as const;
