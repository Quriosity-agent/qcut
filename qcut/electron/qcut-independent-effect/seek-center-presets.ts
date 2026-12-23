export const SEEK_CENTER_PRESETS = [
	{
		"family": "seek",
		"kind": "center-flash",
		"effectId": "7399496997528423720",
		"name": "居中闪切",
		"resourceId": "7273800436128158264",
		"packageHash": "c09bd1e17f936ea18dcfa4cf7e576715",
		"category": "7730",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.3333333333,
		"secondarySlider": "effects_adjust_filter",
		"secondaryDefault": 1,
		"extraControls": [
			{
				"key": "effects_adjust_noise",
				"defaultValue": 0,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/68b097b0aef7afae86308d8a7a557508/shaderGLES/dfa3d0d0f181fb35c412c5778e4a1a41.frag",
			"size": 981,
			"sha256":
				"03f17d34f452e76e4aa19316f3cb99a6f7446d60ea50c0120c70c5d9f3314a20",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/4bf751c2c948342f393eed3dfc122274/shaderGLES/8238e2dcd8356631235c90b64fbda926.frag",
				"size": 9637,
				"sha256":
					"3dce0a8e952290e0bd0394ec0520b552affb4467fb62eb238171b71487a1395d",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/6191fd92fbd3b274413a58d3d23c618a/shaderGLES/269ebe5351de96942293ef4d50e4320b.frag",
				"size": 229,
				"sha256":
					"7403749fb5478622a2444be75bd508c648d4512e5c66d6548ea05cb7b9cd8600",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/4bf751c2c948342f393eed3dfc122274/shaderGLES/8238e2dcd8356631235c90b64fbda926.vert",
				"size": 1246,
				"sha256":
					"171722d61baee2af62506e10d85445df3c48cc2aeffb93b0aad59e6c37819c16",
			},
		],
		"textures": [
			{
				"name": "filter.png",
				"file": "AmazingFeature/image/filter.png",
				"size": 112240,
				"sha256":
					"4e1724b1d09f1a7d40ee28b35ca3f02994fb56b064f502878e4d28a133a6d53c",
				"width": 512,
				"height": 512,
			},
			{
				"name": "b0.png",
				"file": "AmazingFeature/image/b0.png",
				"size": 78558,
				"sha256":
					"f7bd5f0e629efa51f091304f5a94d1073883cf46abcb79c793ecbc303127e078",
				"width": 500,
				"height": 500,
			},
		],
		"streams": [
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/seq/a",
						"prefix": "a",
						"frames": 28,
						"width": 500,
						"height": 500,
						"size": 756759,
						"sha256":
							"a61ac8421a37f3925f6ef91e5951ddb945a7b7b30f93353c051d2dedb0c4360d",
					},
				],
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/src/AE.lua",
			"size": 3891,
			"sha256":
				"480cd667b2aefdc66bf1376c9cbac9d51ca20d771f7343f0135832ac19f5bf0f",
		},
	},
] as const;
