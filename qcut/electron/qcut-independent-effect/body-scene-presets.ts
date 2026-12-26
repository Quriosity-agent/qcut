export const BODY_SCENES = [
	{
		"family": "portrait-effect",
		"kind": "body-scene",
		"effectId": "7399498169383390516",
		"name": "电子屏故障",
		"resourceId": "6997976386413531661",
		"packageHash": "7e9e83271fa77c1cc2b96f3ad4296479",
		"category": "34207",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_vertical_shift",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_size",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_color",
				"defaultValue": 1,
			},
		],
		"streams": [
			{
				"fps": 16,
				"strips": [
					{
						"directory": "AmazingFeature/seq/bg-yuan1",
						"prefix": "bg-yuan1_",
						"digits": 5,
						"width": 512,
						"height": 481,
						"frames": 19,
						"size": 1148770,
						"sha256":
							"e1eefc5c2b85c0ab90b7f2c59256dc9ae80e35956fb6b4eb8139fd708a7f273f",
						"startIndex": 117,
					},
				],
				"paletteAlpha": true,
			},
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 12405,
			"sha256":
				"a1597bc2f4ecd133bb3096a103d95c81df3839eb72d29c768d40c6a66d6191b7",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"c6111a357b06bac0aa510ccca4df9683",
					"shaderGLES",
					"a40d645ee6e04abd7647f3bcdc058df1.frag",
				],
				"size": 3107,
				"sha256":
					"895451f39e570e06578fc16a4f79178758b425391a9079f23cfde2c7458e773b",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"49eb1cdc9e18fdca5f38cb17633d22e0",
					"shaderGLES",
					"3d6c0f0bd25330e1e575c093071b2d7e.frag",
				],
				"size": 2053,
				"sha256":
					"448aa27e269e11fe4a3089cca0c4f8aef80ab2096b07b4e2d3bbc53fbeb06943",
			},
		],
		"layout": "panel",
		"needsPose": true,
		"scale": [0.56, 0.526],
		"period": 2.6875,
		"rate": 1,
	},
	{
		"family": "portrait-effect",
		"kind": "body-scene",
		"effectId": "7399499175701777699",
		"name": "激光几何",
		"resourceId": "6998130105188880909",
		"packageHash": "5debde5f0d4b4801b061ff23aea47d8f",
		"category": "34207",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_vertical_shift",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_size",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_color",
				"defaultValue": 1,
			},
		],
		"streams": [
			{
				"fps": 16,
				"strips": [
					{
						"directory": "AmazingFeature/seq/6-fang_2",
						"prefix": "6-fang_",
						"digits": 5,
						"width": 300,
						"height": 300,
						"frames": 26,
						"size": 1712577,
						"sha256":
							"f5bf861ef6307650eb8d20bc3c6cd84e7cd930b605abe050384132a5ebefb00f",
					},
				],
			},
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 13496,
			"sha256":
				"78dd6be27a20cc166edffdf13c1ca752c75aafa24ac5e6b508b453a1c1e0ddc9",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"6311f1208ffb754977a3865536e62e2e",
					"shaderGLES",
					"b49846499c79ce1304fe65f1e69cf828.frag",
				],
				"size": 1205,
				"sha256":
					"efd9ba329cd18ff265ab971d8c1da11f9d17e94fdabcbed93413327bb33a63a2",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"2fef182bdabd2b9ce327b3814f71b64b",
					"shaderGLES",
					"93d0cf592362402b690e897fb37caaa2.frag",
				],
				"size": 3118,
				"sha256":
					"c8f8456869467df0f5fe460ee3e4fcefd541ddf77de303d53466613251a5ae1f",
			},
		],
		"layout": "prism",
		"needsPose": true,
		"scale": [1.3, 1.3],
		"period": 1.950099999999999,
		"rate": 0.8333,
	},
	{
		"family": "portrait-effect",
		"kind": "body-scene",
		"effectId": "7399499237030923535",
		"name": "闪电环绕",
		"resourceId": "6998102186068546078",
		"packageHash": "34ee2479c421169a560da662ff532547",
		"category": "34207",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_vertical_shift",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_size",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_color",
				"defaultValue": 1,
			},
		],
		"streams": [
			{
				"fps": 16,
				"strips": [
					{
						"directory": "AmazingFeature/seq/5-dian",
						"prefix": "5-dian_",
						"digits": 5,
						"width": 270,
						"height": 270,
						"frames": 34,
						"size": 1629987,
						"sha256":
							"6eabf7b7ecab8de3f5a266a74ea667f031abc07d71f8acb999029eba6f373fd1",
					},
				],
			},
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 14261,
			"sha256":
				"8460601b6b7cfb8ada0355cf7c1ebabd76f6038da7c1d33af020f1413baf211e",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"242790775a5604d88f4b9cbea009035b",
					"shaderGLES",
					"13cadcff3137decc61837a47d0aee9a8.frag",
				],
				"size": 1287,
				"sha256":
					"61e9e91039b0d8e09039cf5f2a0ce8c36d83da51cb1aa3281fb59f9de391f732",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"47a1cc0bf09ad24437f2c1f8279ec345",
					"shaderGLES",
					"58d06602a8699741c9af177c92ffccee.frag",
				],
				"size": 3187,
				"sha256":
					"3dc8e893e91d55d523733aa021ca1ffe15c5309795eca3c86b78bca476ab0fc9",
			},
		],
		"layout": "spark",
		"needsPose": true,
		"scale": [0.9, 0.9],
		"period": 2.125,
		"rate": 1,
	},
] as const;
