export const LAYER_HEAPED_PRESETS = [
	{
		"family": "seek",
		"kind": "stacked-photos",
		"effectId": "7548733837237587225",
		"name": "照片堆积",
		"resourceId": "7548733837237587225",
		"packageHash": "062a0696d40d7e91d037cb7d086dd781",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0.66666666666667,
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiLayer/xshader/shaderLib/shaderGLES/311011f458f3dd960d75dc31e1ae2f74.frag",
			"size": 43233,
			"sha256":
				"046d08e29661630421ed8791452b73cec9460225ce784cf1e3ff462b6b39a9a1",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiAnimSeqLoadAndCrop/xshader/shaderLib/shaderGLES/eade43c2f1bac03288c074b3071433fe.frag",
				"size": 3669,
				"sha256":
					"cad2966ff735e42a7a8216d079ed833dd1f40764b1a19f39e2a711f038209109",
			},
		],
		"textures": [
			{
				"name": "kapiansucaimengban2.png",
				"file": "AmazingFeature/resource/images/kapiansucaimengban2.png",
				"size": 4805,
				"sha256":
					"ee11dd4b71dc8f2dbf084d37ddd3ade4186b9d922241c9cf07ddcebf2e06f5c3",
				"width": 512,
				"height": 512,
			},
			{
				"name": "kapiansucaimengban3.png",
				"file": "AmazingFeature/resource/images/kapiansucaimengban3.png",
				"size": 4808,
				"sha256":
					"eea698a7ea0c76c4f6951421cda36d6f633c652efbf3a1a1876f805f7d3561f3",
				"width": 512,
				"height": 512,
			},
			{
				"name": "kapiansucaimengban1.png",
				"file": "AmazingFeature/resource/images/kapiansucaimengban1.png",
				"size": 4811,
				"sha256":
					"7dbd82301761f1d551f9df65a8110aa7b6d6dbc3bc8f91d82166ccd38997da36",
				"width": 512,
				"height": 512,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 82522,
			"sha256":
				"d268009aec369359db17e5f54cc006b7c810db517324dc0a4a0b09f7449aba21",
		},
	},
] as const;
