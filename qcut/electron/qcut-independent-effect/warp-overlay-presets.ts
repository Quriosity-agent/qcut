import type { WarpProfile } from "./warp-asset.js";
export const WARP_OVERLAYS: readonly WarpProfile[] = [
	{
		"family": "face-prop",
		"kind": "face-warp",
		"effectId": "7559388647145983294",
		"name": "沧桑了",
		"streams": [],
		"resourceId": "7559388647145983294",
		"packageHash": "97a5a4375b8afd39952a3a5e84f99dac",
		"category": "31759",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_intensity",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_background_animation",
				"defaultValue": 0.5,
			},
		],
		"input": 102,
		"gain": 1.9,
		"boundary": {
			"size": 164978,
			"sha256":
				"1a9c5c3278314bd9afb478d0e3ab67fd012f1f60ea0e99fa1f327880e236b52d",
		},
		"organ": {
			"size": 53675,
			"sha256":
				"0020b1576dd4a0981f441c1a701f2f7f60ae06c132edb38e3190aec0c05ee90a",
		},
		"overlay": {
			"layout": "weathered",
			"scripts": [
				{
					"segments": [
						"AmazingFeature",
						"effects",
						"LumiAnimSeqFace",
						"lua",
						"LumiAnimSeqFace.lua",
					],
					"size": 13669,
					"sha256":
						"5768571ce69b72d636c7b8492ef86c7a9bca75f59d94bde4d388b6fc61575859",
				},
				{
					"segments": [
						"AmazingFeature",
						"effects",
						"LumiContrast",
						"lua",
						"ScriptCompContrast.lua",
					],
					"size": 3639,
					"sha256":
						"a045cae2f18441da6719f3a2934399fbcf0a5defe09b3fc7e5b581d5ff9a56a7",
				},
				{
					"segments": [
						"AmazingFeature",
						"effects",
						"LumiFaceReshape",
						"lua",
						"LumiFaceReshape.lua",
					],
					"size": 3650,
					"sha256":
						"cb11ebf27af48745426f84cf74ba1bc5b443e4cbbe25275339d2601341752cc9",
				},
				{
					"segments": [
						"AmazingFeature",
						"effects",
						"LumiLayer",
						"lua",
						"LumiLayer.lua",
					],
					"size": 15583,
					"sha256":
						"9eed41d069f1387843ac407e5ac701917861b7f7d4458aa4fde0cc517334a220",
				},
				{
					"segments": [
						"AmazingFeature",
						"effects",
						"LumiSoftGlow",
						"lua",
						"ScriptCompSoftGlow.lua",
					],
					"size": 9494,
					"sha256":
						"abe06cb88ecc9b68685b1885a9bb104e6463d7f5222a068b4fdd1c2c5c0b6ca6",
				},
				{
					"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiEffect.lua"],
					"size": 678,
					"sha256":
						"bb4de9db4160bd156ab2ccd66b9ef60a39daab36cd02c5942ef3c21207ef76bd",
				},
				{
					"segments": [
						"AmazingFeature",
						"lua",
						"LumiFamily",
						"LumiExportData.lua",
					],
					"size": 3704,
					"sha256":
						"48e6a2f8d89216d2220fe170a6e2069fd86b4803d51d3bb4fca38952b51ebda0",
				},
				{
					"segments": [
						"AmazingFeature",
						"lua",
						"LumiFamily",
						"LumiManager.lua",
					],
					"size": 20788,
					"sha256":
						"70fedd6c104f2307065a032313c240e0d0750bfeab353a0e6862975749e20a98",
				},
				{
					"segments": [
						"AmazingFeature",
						"lua",
						"LumiFamily",
						"LumiObjectExtension.lua",
					],
					"size": 15578,
					"sha256":
						"6a1a868124f3cae5e0e3f6630ffb6db836e28f3526e6796664298135ff664dc4",
				},
				{
					"segments": [
						"AmazingFeature",
						"lua",
						"LumiFamily",
						"LumiParamsSetter.lua",
					],
					"size": 15259,
					"sha256":
						"8c6f488d567a8fb7ea1cbb6638bcf16be41fa5e48c65c9d07c43ce21ec3919c6",
				},
			],
			"image": {
				"segments": ["AmazingFeature", "resource", "images", "zangtu.png"],
				"size": 102241,
				"sha256":
					"13b125872ee32d920b909bc140e4ccc9c9841c0d195db928ce257d0478ec1fc1",
				"width": 1000,
				"height": 1000,
			},
			"shaders": [
				{
					"segments": [
						"AmazingFeature",
						"effects",
						"LumiAnimSeqFace",
						"xshader",
						"shaderLib",
						"shaderGLES",
						"4371507749847ace4183f20c6f20ffe9.frag",
					],
					"size": 592,
					"sha256":
						"89d08d5d0ef2bad8eff2415a40379d28988a103d9bbece582eb5b9448cee269e",
				},
				{
					"segments": [
						"AmazingFeature",
						"effects",
						"LumiAnimSeqFace",
						"xshader",
						"shaderLib",
						"shaderGLES",
						"4371507749847ace4183f20c6f20ffe9.vert",
					],
					"size": 1387,
					"sha256":
						"837d9d70175dc2fb8f30aa7bd19f39c4c263059031a588ca2d13f3ac23e14158",
				},
				{
					"segments": [
						"AmazingFeature",
						"effects",
						"LumiContrast",
						"xshader",
						"shaderLib",
						"shaderGLES",
						"f680191d3693bd2b4ffb31e7902fa399.frag",
					],
					"size": 1966,
					"sha256":
						"b01fe5fe33d63ae0839f2d89e9fda9a7fe5c062779bb615f8de0834e8819235d",
				},
				{
					"segments": [
						"AmazingFeature",
						"effects",
						"LumiLayer",
						"xshader",
						"shaderLib",
						"shaderGLES",
						"311011f458f3dd960d75dc31e1ae2f74.frag",
					],
					"size": 43233,
					"sha256":
						"046d08e29661630421ed8791452b73cec9460225ce784cf1e3ff462b6b39a9a1",
				},
				{
					"segments": [
						"AmazingFeature",
						"effects",
						"LumiSoftGlow",
						"xshader",
						"shaderLib",
						"shaderGLES",
						"b7dd94c79e88030e9e7a71fc42b92d17.frag",
					],
					"size": 3017,
					"sha256":
						"25dd62452063b1724f8c066f24de03feebef82f7c5ef1d49e3c129fa48e799eb",
				},
				{
					"segments": [
						"AmazingFeature",
						"effects",
						"LumiSoftGlow",
						"xshader",
						"shaderLib",
						"shaderGLES",
						"0c8060323b87d6925c803844c07aa00c.frag",
					],
					"size": 1346,
					"sha256":
						"56030a38f6dfe5cb1af158aaf2c407a8563da7fad3c16ed7ec5bd9ece2426c00",
				},
				{
					"segments": [
						"AmazingFeature",
						"effects",
						"LumiSoftGlow",
						"xshader",
						"shaderLib",
						"shaderGLES",
						"90bd4522df84fe599ccf0f28bf33c613.frag",
					],
					"size": 1499,
					"sha256":
						"a728d86ad82788903bfcd915bb2f1475f8468e8b3bef5f18541f7e00a3b3af4f",
				},
				{
					"segments": [
						"AmazingFeature",
						"effects",
						"LumiSoftGlow",
						"xshader",
						"shaderLib",
						"shaderGLES",
						"2330c4862f21d11128f50efd5c826885.frag",
					],
					"size": 881,
					"sha256":
						"5f41893d1138b247aa1d56da712debdb3700a4fe1a325df5fba385b241b63336",
				},
			],
		},
	},
	{
		"family": "face-prop",
		"kind": "face-warp",
		"effectId": "7574623038814031166",
		"name": "鼻青脸肿",
		"streams": [],
		"resourceId": "7574623038814031166",
		"packageHash": "9f90eb20e134abe9878ff2b5663fc934",
		"category": "31759",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_intensity",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_distortion",
		"secondaryDefault": 0.5,
		"input": 122,
		"gain": 1,
		"boundary": {
			"size": 77614,
			"sha256":
				"73b1e22027ad5c2c92a66fe4d451b08e1b368dd1e89c64942fe86906cc579a6c",
		},
		"organ": {
			"size": 42367,
			"sha256":
				"571b7e08db412647180a59fa3649adc7b6d98a0ea9eec42a0f6be90e5d259eec",
		},
		"overlay": {
			"layout": "bruise",
			"scripts": [
				{
					"segments": [
						"AmazingFeature",
						"effects",
						"LumiFaceFillSticker",
						"lua",
						"LumiFaceFillSticker.lua",
					],
					"size": 4276,
					"sha256":
						"f0a2e95b5ab4e59ba82ca76a62ab7d2795eff4da75028e4ee95286cd1138f86c",
				},
				{
					"segments": [
						"AmazingFeature",
						"effects",
						"LumiFaceReshape",
						"lua",
						"LumiFaceReshape.lua",
					],
					"size": 3650,
					"sha256":
						"cb11ebf27af48745426f84cf74ba1bc5b443e4cbbe25275339d2601341752cc9",
				},
				{
					"segments": [
						"AmazingFeature",
						"effects",
						"LumiLayer",
						"lua",
						"LumiLayer.lua",
					],
					"size": 15583,
					"sha256":
						"9eed41d069f1387843ac407e5ac701917861b7f7d4458aa4fde0cc517334a220",
				},
				{
					"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiEffect.lua"],
					"size": 678,
					"sha256":
						"bb4de9db4160bd156ab2ccd66b9ef60a39daab36cd02c5942ef3c21207ef76bd",
				},
				{
					"segments": [
						"AmazingFeature",
						"lua",
						"LumiFamily",
						"LumiExportData.lua",
					],
					"size": 4419,
					"sha256":
						"b2e49dc3c939ae16a16f7a3a9ed2421293deebd92fc9fb2bc26622c861bcf3bc",
				},
				{
					"segments": [
						"AmazingFeature",
						"lua",
						"LumiFamily",
						"LumiManager.lua",
					],
					"size": 20788,
					"sha256":
						"70fedd6c104f2307065a032313c240e0d0750bfeab353a0e6862975749e20a98",
				},
				{
					"segments": [
						"AmazingFeature",
						"lua",
						"LumiFamily",
						"LumiObjectExtension.lua",
					],
					"size": 15578,
					"sha256":
						"6a1a868124f3cae5e0e3f6630ffb6db836e28f3526e6796664298135ff664dc4",
				},
				{
					"segments": [
						"AmazingFeature",
						"lua",
						"LumiFamily",
						"LumiParamsSetter.lua",
					],
					"size": 15259,
					"sha256":
						"8c6f488d567a8fb7ea1cbb6638bcf16be41fa5e48c65c9d07c43ce21ec3919c6",
				},
			],
			"image": {
				"segments": ["AmazingFeature", "resource", "images", "bqlz.png"],
				"size": 558031,
				"sha256":
					"0e855688f557cef6e8e63a618fc925d341e9c99015f6e0b814992007b477a450",
				"width": 2000,
				"height": 2000,
			},
			"shaders": [
				{
					"segments": [
						"AmazingFeature",
						"effects",
						"LumiFaceFillSticker",
						"xshader",
						"shaderLib",
						"shaderGLES",
						"c5a980dd51b24c117152df2522625f55.frag",
					],
					"size": 207,
					"sha256":
						"6601114f1fbf4646c016b008a9e6824c9bbeaa604c1e7e009636b82ee66c745a",
				},
				{
					"segments": [
						"AmazingFeature",
						"effects",
						"LumiLayer",
						"xshader",
						"shaderLib",
						"shaderGLES",
						"311011f458f3dd960d75dc31e1ae2f74.frag",
					],
					"size": 43233,
					"sha256":
						"046d08e29661630421ed8791452b73cec9460225ce784cf1e3ff462b6b39a9a1",
				},
			],
			"mesh": {
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiFaceFillSticker",
					"mesh",
					"trueMask.mesh",
				],
				"size": 45481,
				"sha256":
					"a6809462c73c3cd3a672b2cd8cfe4c379c12a381a894cd6153d2ac57d7357ddf",
			},
		},
	},
];
