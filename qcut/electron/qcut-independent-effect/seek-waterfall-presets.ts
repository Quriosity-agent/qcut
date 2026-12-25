export const SEEK_WATERFALL_PRESETS = [
	{
		"family": "seek",
		"kind": "waterfall",
		"effectId": "7399495860045745408",
		"name": "瀑布开幕",
		"resourceId": "7351689682138174006",
		"packageHash": "40302b179496192f561cae2b911c0e9a",
		"category": "7728",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": Math.fround(0.581),
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 1,
		"extraControls": [
			{
				"key": "effects_adjust_texture",
				"defaultValue": 0.218,
			},
			{
				"key": "effects_adjust_distortion",
				"defaultValue": 0.431,
			},
			{
				"key": "effects_adjust_range",
				"defaultValue": 0.405,
			},
			{
				"key": "effects_adjust_blur",
				"defaultValue": 0.286,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/f20bafbc951a170c096a85c06986aeca/shaderGLES/6bc3c5d626123b6c495f2cd86f65fd58.frag",
			"size": 619,
			"sha256":
				"6b6466bb9da45cadf997f76f03684b561e2feb1df6693012aaf9d2a4292727fe",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/dac7a77caca58ba59f03c2f8e7147ab0/shaderGLES/f4e48cbc31692e962805cb090d717ebe.frag",
				"size": 1539,
				"sha256":
					"097fce788c11e86feb4e62209c07d6489f40819569a46518cb11700f426c2e68",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/d55cf486c2264d446e2ed9b7a3c08338/shaderGLES/b121564107816a97ce2dafcc9fd8b965.frag",
				"size": 813,
				"sha256":
					"098272fabe1302365464c4462d11e7341201d31c300bd86c4548e79c8c4fdb82",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/57340d030d38e92190787422afef2f25/shaderGLES/35234cd89b6db67c3a651f44fc55354b.frag",
				"size": 4117,
				"sha256":
					"a87293da56b01e5514128d75dc0d33cbea10653a34b69541b8d6f0ffcf63a4f5",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/ad3b49309b5f19460e43ffe270e52efd/shaderGLES/79a4625323caa339085089213de3516a.frag",
				"size": 4140,
				"sha256":
					"ee2d0d39306d1ff052d7b86c72a2abe08c1631168428c81c723795a3a0e3089f",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/9a5dabbc8dd30c9d4fe661626dccdd8b/shaderGLES/87bceb1bddbd148990c1ae6d1df6a787.frag",
				"size": 1275,
				"sha256":
					"6254543909681903396fb9d1a0e3cd6dd93ff2e4ef54cc81910fb31cc1c8855e",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/574e812eac58f1e77f5c5fa8e2c1d42d/shaderGLES/a715cdef5a2d052fd54a23cc522d872a.frag",
				"size": 1294,
				"sha256":
					"4f606f5572b68465b424f99507a7b66b549e07c4ea8785d7d26e4216ed9f36cc",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/e333555a83a0d9be1f6b115cc31993d8/shaderGLES/1f42e56069f022e12fd9950d42b6e160.frag",
				"size": 1777,
				"sha256":
					"cae7e42a5f407084dbac91c0e5a06761bdefb6ef451ffd77a0c03e76762356d4",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/8ecfbbc6484123a7360c21164b8e96e6/shaderGLES/34f096a488796c88fb0b25f6b39fdabd.frag",
				"size": 584,
				"sha256":
					"4801f80ac65260611168ccabf4c87bac72fddcf98371441fd4ee1a4bc0937939",
			},
		],
		"textures": [],
		"clips": [
			{
				"file": "AmazingFeature/mp4/waterfall.mp4",
				"size": 1150176,
				"sha256":
					"0eb62acfc8db8c5c5398cf6e431dc09696a574115c582f5ef1cbfeb6228abf66",
				"width": 720,
				"height": 1280,
				"frames": 80,
				"fps": 30,
			},
			{
				"file": "AmazingFeature/mp4/waterfallmask.mp4",
				"size": 297840,
				"sha256":
					"8a931c6ae4b32723f9a1bea6a08a12f66ff63e7a151223294ec6813be8777932",
				"width": 540,
				"height": 960,
				"frames": 90,
				"fps": 30,
			},
		],
	},
] as const;
