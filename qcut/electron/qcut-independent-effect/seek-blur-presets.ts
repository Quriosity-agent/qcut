import type { SeekPreset } from "./seek-presets.js";
export const SEEK_BLUR_PRESETS = [
	{
		"family": "seek",
		"kind": "blue-line",
		"effectId": "7399492040968473891",
		"name": "蓝线模糊",
		"resourceId": "6920136330563293704",
		"packageHash": "e61c356bd2a0be4cb855baa88d99c2e0",
		"category": "7730",
		"vip": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_blur",
		"secondaryDefault": 1,
		"fragment": {
			"file":
				"gaussBlur/Library/ShaderData/f0a34bffba9a9a78c2aa2e16f20f1e01/shaderGLES/e69eb30f114c90fcfffadcb17013e3dd.frag",
			"size": 2065,
			"sha256":
				"a5f388c92d2ea12f7e09ae4f306bb810763afe00807f46aef3210a5fc9a195e7",
		},
		"stages": [
			{
				"file":
					"gaussBlur/Library/ShaderData/c3fd7e42eb207f2a408c5dc3135da074/shaderGLES/147ae21294edded4b728d59deabe096d.frag",
				"size": 1723,
				"sha256":
					"1246893f30d08c3c7cccb084b8b05163e8812d39ecf9974471e99e8d076227e6",
			},
			{
				"file":
					"gaussBlur/Library/ShaderData/f113dbac1a8d9057271d35a4366dcec9/shaderGLES/2d344683fb77b01839c46172481d2cee.frag",
				"size": 496,
				"sha256":
					"aa612665595f5304fbfe596fa5ce3ee8498513dccf94f0c4074aa3b7a63e7293",
			},
		],
		"textures": [
			{
				"file": "gaussBlur/image/line.png",
				"size": 1684,
				"sha256":
					"0fa7ef82a9b5dc74c2fae783fd5c58d24d5718a90921378652c76f1d80417e6d",
				"name": "image0",
				"width": 1200,
				"height": 69,
			},
		],
	},
	{
		"family": "seek",
		"kind": "tilt-shift",
		"effectId": "7399495538338581812",
		"name": "移轴模糊",
		"resourceId": "7246784641384845861",
		"packageHash": "7ffb0fa1949c5917e51701c5719f10da",
		"category": "7728",
		"vip": true,
		"slider": "effects_adjust_range",
		"defaultValue": 0.1,
		"secondarySlider": "effects_adjust_blur",
		"secondaryDefault": 0.7,
		"extraControls": [
			{
				"key": "effects_adjust_vertical_shift",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_rotate",
				"defaultValue": 0,
			},
			{
				"key": "effects_adjust_color",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_filter",
				"defaultValue": 0,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/ed14de643f6778276fda56ea6cfea6a5/shaderGLES/baca13ac4d0404cd1943245f05becd0c.frag",
			"size": 2787,
			"sha256":
				"2f75309be1ea6b5033cb462d330ab6068d039d4d4bf1233710edb7b1eb0d6028",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/0d875c97383df370556e626ba0441edd/shaderGLES/ca533c18c21d3ecd7f0d26be2b988cdb.frag",
				"size": 1727,
				"sha256":
					"57a416a5d43f2c89af6f7033d5e0b230f38dae40ad8a63415bbfdae7db236fa1",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/48f3d3c6cf78a75ab0e8fc519a8fb937/shaderGLES/a463ab4300f44424fec55e8122aadfbc.frag",
				"size": 2304,
				"sha256":
					"2fd16b75ded05e596c66096b04e24f667b07452ea6d0ac4dd20132d5fe86cb7b",
			},
		],
		"textures": [
			{
				"file": "AmazingFeature/image/filter.png",
				"size": 2498,
				"sha256":
					"41181b689186eb861d2ec25ca66618d632f2d5903ed4e01bfe705dd8063d71b5",
				"name": "image0",
				"width": 512,
				"height": 512,
			},
		],
	},
	{
		"family": "seek",
		"kind": "midnight",
		"effectId": "7399495215330970932",
		"name": "零点解锁",
		"resourceId": "6907054642123772430",
		"packageHash": "4553843903dc5e76a87eaf322c4b2e51",
		"category": "7728",
		"vip": false,
		"slider": "effects_adjust_blur",
		"defaultValue": 0.5,
		"fragment": {
			"file":
				"amazingfeature/Library/ShaderData/346673dbba36934b830dbdd1a0a3b6b3/shaderGLES/8870f146a66e43a598e8290225266f48.frag",
			"size": 1698,
			"sha256":
				"bc0262050c94e28bdf5b4bbaa2b90c124e2d5b9f7ce155edfe6d43e8ba62917b",
		},
		"stages": [
			{
				"file":
					"amazingfeature/Library/ShaderData/37249047e1b821329eff85c2e706f3b2/shaderGLES/378498213861fe2c1d929be4c7034a26.frag",
				"size": 3496,
				"sha256":
					"857b13b77e610f7a9b9bb5bcd1c258b1b8316d2e7841845aba60a5a27975a585",
			},
		],
		"textures": [
			{
				"file": "amazingfeature/image/point.png",
				"size": 893,
				"sha256":
					"a19ffa45f542a8ea825c53eec84e43077753fce00e78702db49a7226a1c71cee",
				"name": "image0",
				"width": 126,
				"height": 38,
			},
			{
				"file": "amazingfeature/image/dl.png",
				"size": 2137,
				"sha256":
					"3b4206451915b6fbd6ee060f143121f717cbace6057101e4ff6a1f04710bbba3",
				"name": "image1",
				"width": 177,
				"height": 89,
			},
			{
				"file": "amazingfeature/image/00-00.png",
				"size": 11800,
				"sha256":
					"4fede23d8f61b8d781779ba8fe47d912c07ccd56607358f61dfd1653e87d5313",
				"name": "image2",
				"width": 371,
				"height": 306,
			},
			{
				"file": "amazingfeature/image/23-59.png",
				"size": 13622,
				"sha256":
					"49a37aaa7bd0ea0e873a7553907c05c7c74a33ab816bcd5e38e2ab3421692722",
				"name": "image3",
				"width": 371,
				"height": 306,
			},
		],
	},
	{
		"family": "seek",
		"kind": "spin-focus",
		"effectId": "7399493943726984488",
		"name": "旋焦",
		"resourceId": "7224445669698703909",
		"packageHash": "4a02930509fa421df8cdd25e7960b635",
		"category": "7728",
		"vip": true,
		"slider": "effects_adjust_intensity",
		"defaultValue": 1,
		"secondarySlider": "effects_adjust_speed",
		"secondaryDefault": 0.33,
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/39c6b97cba50a05b8e0fcae980c6a900/shaderGLES/84387405e9ab07359ed5b1882f6eed19.frag",
			"size": 2065,
			"sha256":
				"a5f388c92d2ea12f7e09ae4f306bb810763afe00807f46aef3210a5fc9a195e7",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/8a05b4be9046d303cb05fbbd183bd332/shaderGLES/e12eb789b51bbb9b587f82ea791f773b.frag",
				"size": 1723,
				"sha256":
					"1246893f30d08c3c7cccb084b8b05163e8812d39ecf9974471e99e8d076227e6",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/271b955942d7647f551b3418ec596db2/shaderGLES/3f2e6d76d41d3a81c5ab968a2bce2783.frag",
				"size": 1661,
				"sha256":
					"a4f5d5900779819faea2ff336bf43f4dc7f59d8c3b67827d17c95d5ef55cfe1d",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/ae01b8fabce5676d0af88e838174dfa9/shaderGLES/fed41bc1653bdc8c3b03bc3693eca356.frag",
				"size": 2251,
				"sha256":
					"03e2cce9c37c71860ec281c8dfa1a45553652e580bdcb084b8f076940738dd24",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/76e56cb427fa101385732d6421ac3508/shaderGLES/65534b17aa632850945bf0cd51c8b78d.frag",
				"size": 2257,
				"sha256":
					"64dccda157f249b2bb6036b27929b1eeedc7d489988c746d2d353bbbc89e8935",
			},
		],
		"textures": [],
	},
	{
		"family": "seek",
		"kind": "cross-shake",
		"effectId": "7399496909007752463",
		"name": "交叉震闪",
		"resourceId": "7291135461697786423",
		"packageHash": "a6a61db8629d843cac7f67a1c461fee2",
		"category": "7730",
		"vip": true,
		"slider": "effects_adjust_color",
		"defaultValue": 0.3,
		"secondarySlider": "effects_adjust_speed",
		"secondaryDefault": 0.5,
		"extraControls": [
			{ "key": "effects_adjust_background_animation", "defaultValue": 0.3 },
			{ "key": "effects_adjust_intensity", "defaultValue": 1 },
			{ "key": "effects_adjust_luminance", "defaultValue": 1 },
			{ "key": "effects_adjust_distortion", "defaultValue": 0.3 },
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/77730ffb78bf281bf996538522cdf026/shaderGLES/130b6fb5cf3f51f6200a0ea82172253a.frag",
			"size": 2175,
			"sha256":
				"503161e8454d23faf3415ba9b3118c20d67bc0f5139cd99ab53d7efb448ef4cf",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/db2768f39d9db9c4aa0a80e574cfa6f0/shaderGLES/cb07b27099a1774c34eb4a5e3137df57.frag",
				"size": 1163,
				"sha256":
					"4a9e02f416ff86d5315dbdb03b21c68086cdc9db34738af30442a545e7309027",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/d968223941c906efb1a56440dbb6c8f2/shaderGLES/acc9bbcd733716c40033525ac153be21.frag",
				"size": 2124,
				"sha256":
					"6896af38464422172ec7808f02444bf1fa8e312c4ef864086369425b88642a32",
			},
		],
		"textures": [
			{
				"file": "AmazingFeature/image/filter.png",
				"size": 119483,
				"sha256":
					"4f2b4fdeecc2dacb1f9f1513374bd3aaa635f000edd496bdca5202aa9b7e9144",
				"name": "image0",
				"width": 512,
				"height": 512,
			},
			{
				"file": "AmazingFeature/image/色条.png",
				"size": 545,
				"sha256":
					"9325a143458eb73cc018b9ea5881dd9b6fe11e574fc8c7d95309608ca3d11a14",
				"name": "image1",
				"width": 500,
				"height": 10,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/SeekModeScript.lua",
			"size": 14688,
			"sha256":
				"df7485081a5fae1b63d5eafe90560e8de46c2f3add44604e1c1b37a7415b2733",
		},
	},
] as const satisfies readonly SeekPreset[];
export type SeekBlurKind = (typeof SEEK_BLUR_PRESETS)[number]["kind"];
