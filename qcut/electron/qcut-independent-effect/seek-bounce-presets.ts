export const SEEK_BOUNCE_PRESETS = [
	{
		"family": "seek",
		"kind": "rebound-shake",
		"effectId": "7399492153971379456",
		"name": "回弹摇摆",
		"resourceId": "7146090225855369742",
		"packageHash": "3c37fc7745e52064aa3005d2c23e1cdf",
		"category": "39539",
		"vip": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.3,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 0,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/1869ddd49144f24b729c5b49cf3d7b76/shaderGLES/7b83915c630fec56ff5979783307d59e.frag",
			"size": 303,
			"sha256":
				"b8b88e1ba7879361c7a7d71d04e6141a96eb00da2db3bf049a02d87cd6f2853b",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/6b74e4d6ed253f92250f781948ecb7be/shaderGLES/5b18ebcead692726dc8508ff97584870.frag",
				"size": 731,
				"sha256":
					"04e2bda843953efdba59d8e2c04718ba52554956e545a1d61a43410aad793606",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/1869ddd49144f24b729c5b49cf3d7b76/shaderGLES/7b83915c630fec56ff5979783307d59e.vert",
				"size": 812,
				"sha256":
					"06179aed8d8d80cf80cab510a9f060f0dae9b8f355c32e3036760f277e31e4d6",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/6b74e4d6ed253f92250f781948ecb7be/shaderGLES/5b18ebcead692726dc8508ff97584870.vert",
				"size": 926,
				"sha256":
					"f647c4b6d00ad7249aea3cf400913df6cc624ef5d1f6cf56acec523cda1807a4",
			},
		],
		"textures": [],
		"animation": {
			"file": "AmazingFeature/lua/SeekModeScript.lua",
			"size": 19675,
			"sha256":
				"ef0573af7b6ac4212f34fcc1a477d1fe32f42d344b55f5e2541ffa39a3ab3651",
		},
	},
	{
		"family": "seek",
		"kind": "flash-jump",
		"effectId": "7399494783254760744",
		"name": "闪光弹跳",
		"resourceId": "7210315941396091447",
		"packageHash": "b70b44a8325222efcbd48eb6a511cabc",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.7,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_luminance",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_blur",
				"defaultValue": 0.2,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/bf735ca06adbc8ce40ee315a34d8e287/shaderGLES/67847ca790fbbcb23940ef2fcc156e5b.frag",
			"size": 571,
			"sha256":
				"d5f70987cabe5f024a9d4cdc3c504eea10cd3076a0296f083eb8d7ba78f15d64",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/7b8878b66067008b3ba933bf2866036e/shaderGLES/083a0866bac76561202b6fb80f6b48ea.frag",
				"size": 1065,
				"sha256":
					"4c15a0903304d55d40896cedb69be9ac9ce751cdf275af3270425b897ac7d4de",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/bf735ca06adbc8ce40ee315a34d8e287/shaderGLES/67847ca790fbbcb23940ef2fcc156e5b.vert",
				"size": 844,
				"sha256":
					"d6fe59a7c521fb7be61576fe8b3fba094d20aa10ce018dd7ce5f30ac586f5eec",
			},
		],
		"textures": [],
		"animation": {
			"file": "AmazingFeature/lua/SeekModeScript.lua",
			"size": 51470,
			"sha256":
				"2186103b6837387c422cef17d9c88d3846cd79d1cb98e0b38ac71dbd1ee1376c",
		},
	},
] as const;
