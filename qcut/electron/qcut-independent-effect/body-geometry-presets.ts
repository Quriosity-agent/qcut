export const BODY_GEOMETRY = [
	{
		"family": "portrait-effect",
		"kind": "body-geometry",
		"effectId": "7399497077006339343",
		"name": "机械几何",
		"resourceId": "6997682380454498824",
		"packageHash": "fce07a1e1b2dbdb8675e35c4d0d1dd10",
		"category": "34204",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0.5,
		"extraControls": [{ "key": "effects_adjust_color", "defaultValue": 1 }],
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 18247,
			"sha256":
				"339f718669f3e522433e133179e8aed35717ba6dd691777b111cb83ab3aa89f0",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"b93216e74c2a574912bc3d20c74d3cf3",
					"shaderGLES",
					"b335d75c6bd36477e80b4e853f6e5c59.frag",
				],
				"size": 343,
				"sha256":
					"93e5f3ab95e7bde509cf8b023947579d469ab89acd5f5ab2cd8bd1c9450664e0",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"63a0a7f6dbb69a1d80eac2afa5ab8a77",
					"shaderGLES",
					"fd7e24440d29f23130c39b6391a02983.frag",
				],
				"size": 1626,
				"sha256":
					"3b536806e2c5706cd49be95c20942e8bab33a0d197b5119c30b0ab88fac3ea58",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"b3abe7eb1658cd586f1758dc00d0092d",
					"shaderGLES",
					"b865685808f8a2fc5ad802b7d6c5371c.frag",
				],
				"size": 1641,
				"sha256":
					"52bc9917b2cc5707e92eb485261c04a132e33f70708f11a6f34f3a02872f62c4",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"344d256ccbc56fd857a6197dade6cf17",
					"shaderGLES",
					"f21b8549dd48cd10915a687239d837e2.frag",
				],
				"size": 316,
				"sha256":
					"8d3647075bced345f006f5518aeebaf400fb977f27d5db554e504d6d5d48f162",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"6cec4db394b2280bd5553d773f844214",
					"shaderGLES",
					"a30c81ebf9e2b8ca8f9e41bcf7074a9f.frag",
				],
				"size": 3241,
				"sha256":
					"c0401bb1100181c6ad22e704289358c1c76d5b9a30db8e99fc621e959caab685",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"ac04663ac05cfebc88d443fd87032712",
					"shaderGLES",
					"35a8b641752e4a4e6da1fcfa0bb0aa5a.frag",
				],
				"size": 2026,
				"sha256":
					"f74afbf4d7952204d1f35881db831c2ad28b85b69e097695c31ea18fe37ffd40",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"379e53266340b3e19ea6af63317b4024",
					"shaderGLES",
					"3cc213f63a6ee50e715d03c2cca4c81d.frag",
				],
				"size": 2931,
				"sha256":
					"cc55133fee3c1a4c510a8b7d07b092cfd505311a5d38a34dc1a90694188344c4",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"6ca876cfbcbce66fcadbde1780c70ff5",
					"shaderGLES",
					"d99cce565343fb9f544c1a214ef18e05.frag",
				],
				"size": 3109,
				"sha256":
					"6b03c380fa015c50b3a81c40c0d51368446d308e031eac43aaf38d2bae8627dd",
			},
		],
		"streams": [
			{
				"fps": 16,
				"strips": [
					{
						"directory": "AmazingFeature/seq/Arrow",
						"prefix": "Arrow_",
						"digits": 5,
						"width": 256,
						"height": 256,
						"frames": 22,
						"size": 117463,
						"sha256":
							"65a2aa06a65869a9d4a64e14458a4b60f6ba4008967b4713d2456e92e7b389cb",
						"startIndex": 5,
					},
				],
				"paletteAlpha": true,
			},
			{
				"fps": 16,
				"strips": [
					{
						"directory": "AmazingFeature/seq/Triangle",
						"prefix": "Triangle_",
						"digits": 5,
						"width": 300,
						"height": 258,
						"frames": 20,
						"size": 162642,
						"sha256":
							"ccf67208a7855737143f646dd36a3b3459f532aeca8bb403ccb841f31a0f47f4",
						"startIndex": 11,
					},
				],
				"paletteAlpha": true,
			},
		],
		"layout": "geometry",
		"images": [
			{
				"segments": ["AmazingFeature", "image", "color.png"],
				"size": 3990,
				"sha256":
					"da1309aba240d9d9118a922ccfa8a64f299aeb568ec4ca7dba54b2472b8bd3d5",
				"width": 1000,
				"height": 1,
			},
		],
	},
] as const;
