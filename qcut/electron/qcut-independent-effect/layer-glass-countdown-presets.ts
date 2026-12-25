export const LAYER_GLASS_COUNTDOWN_PRESETS = [
	{
		"family": "seek",
		"kind": "glass-countdown",
		"effectId": "7454157863196299802",
		"name": "倒计时 III",
		"resourceId": "7454157863196299802",
		"packageHash": "38e38946fa31a8c6ee06c86931f6cdd4",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_blur",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_size",
				"defaultValue": 0.375,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiAnimSeqLoadAndCrop/xshader/shaderLib/shaderGLES/eade43c2f1bac03288c074b3071433fe.frag",
			"size": 3694,
			"sha256":
				"c6234921ff63b614de29afe2fbe8e873b1997b1fa50b88b32147246331961de7",
		},
		"stages": [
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
			{
				"file":
					"AmazingFeature/effects/LumiLayer/xshader/shaderLib/shaderGLES/311011f458f3dd960d75dc31e1ae2f74.frag",
				"size": 43233,
				"sha256":
					"046d08e29661630421ed8791452b73cec9460225ce784cf1e3ff462b6b39a9a1",
			},
			{
				"file":
					"AmazingFeature/effects/LumiOpticsCompensation/xshader/shaderLib/shaderGLES/fecff2914a81d9929af769cf03afda12.frag",
				"size": 1979,
				"sha256":
					"cd6c4cf446c98f9d4902ca9f2702ae4cfe55d0362a74d7e5b3c281d4051c60b5",
			},
			{
				"file":
					"AmazingFeature/effects/LumiOpticsCompensation/xshader/shaderLib/shaderGLES/65da8ec05222aefedb41932e01a70cdf.frag",
				"size": 2308,
				"sha256":
					"de5b811dd983912274941b20956855fd685f691df53716a46823db32a027f153",
			},
			{
				"file":
					"AmazingFeature/effects/LumiUnmult/xshader/shaderLib/shaderGLES/5c6088911296a76ef4d7ceb3d159e845.frag",
				"size": 541,
				"sha256":
					"1e4371bbc49cba858b26a345d9107157adeaa7cc7a5825315f666a3af76a7a3a",
			},
			{
				"file":
					"AmazingFeature/effects/LumiVATCountOne/xshader/shaderLib/shaderGLES/54df81f6753f37793db37b266e45df3e.frag",
				"size": 2319,
				"sha256":
					"46380443af12ad3dd866629d16e45c2eec6f1151d56f0102b69fd5089772f032",
			},
			{
				"file":
					"AmazingFeature/effects/LumiVATCountThree/model/three_mesh.model",
				"size": 138375,
				"sha256":
					"8332825292c2a16e284beaea7d94e41a75f8d6ea0cb900dfc33bc748460d315e",
			},
			{
				"file":
					"AmazingFeature/effects/LumiVATCountThree/texture/three_pos_EXR.texture",
				"size": 393940,
				"sha256":
					"579f314cb4840b75f09f54159c72d6dfb90c7ff9d2cdf14cefd13948a6bbe8de",
			},
			{
				"file": "AmazingFeature/effects/LumiVATCountTwo/model/two_mesh.model",
				"size": 78471,
				"sha256":
					"6f6653f3edb2e6b3b41482a1b8474beb23f8dab0f968f00c0df6254f297c466c",
			},
			{
				"file":
					"AmazingFeature/effects/LumiVATCountTwo/texture/two_pos_EXR.texture",
				"size": 197328,
				"sha256":
					"c560b3fb8040f584e7ef698e51b265e597a25cc72475789d1b1078b8916c1eb5",
			},
			{
				"file": "AmazingFeature/effects/LumiVATCountOne/model/one_mesh.model",
				"size": 17539,
				"sha256":
					"339d30e0c8d3cef125c8424c274612361505a10e4325b0f3045b33799045f07e",
			},
			{
				"file":
					"AmazingFeature/effects/LumiVATCountOne/texture/one_pos_EXR.texture",
				"size": 33456,
				"sha256":
					"8653bc5037b570c8d268959acc64c8590f9ad1635b150c7e3fc3c03442d52227",
			},
		],
		"textures": [],
		"streams": [
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/蒙版-1",
						"prefix": "B_RLMa_5_",
						"frames": 91,
						"width": 720,
						"height": 1280,
						"size": 1491886,
						"sha256":
							"99aaceb1c37a57c6ed233a4c522df3f3ef7acfb9f67914b17e7d087d5f7186ef",
						"digits": 4,
					},
				],
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 33549,
			"sha256":
				"ba3418c7f96c0192639f9ec0f7fc2ee12ea5d03873d2341e1528251626c415ee",
		},
		"clips": [
			{
				"file": "AmazingFeature/resource/video/glass720.mp4",
				"size": 810671,
				"sha256":
					"4f27bc1167954f02f0e3e4b064689765805c5699a977b93d57429d7aeb534e7c",
				"width": 720,
				"height": 1280,
				"fps": 30.0,
				"frames": 91,
			},
		],
	},
] as const;
