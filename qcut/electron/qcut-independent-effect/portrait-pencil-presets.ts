export const PORTRAIT_PENCILS = [
	{
		"family": "portrait-effect",
		"kind": "portrait-pencil",
		"effectId": "7414307598444399906",
		"name": "手绘描边",
		"resourceId": "7406177019404227109",
		"packageHash": "8208c6085bd79dd8f80ce4ebc6833f05",
		"category": "34203",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"script": {
			"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiExportData.lua"],
			"size": 7502,
			"sha256":
				"488dd4d1d3b5c560431bdfbf15ae470e2525148ccf180e2c84f0a47c2a89f0d6",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"0f8c4b8330b793dbbe10f9db5489baf7",
					"shaderGLES",
					"d75ff46ee3c2f8c4ef02d06a38ec0080.frag",
				],
				"size": 424,
				"sha256":
					"ed405a0d9d099d9a41730d9c5330d7a44d0af5d7a3a9b91d3093f1f577b1ee6c",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"3ff8e195d045d4ba035a56399fd8f166",
					"shaderGLES",
					"10a38cfbd7e100c7e00f9200e4195143.frag",
				],
				"size": 4831,
				"sha256":
					"e9c8d217fb4fb9f70a556f6d90de405c2f1aabb6abf16a6fe6e7519965ff3e56",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"6b4958b413ac5eb9e444a4c204a74cb4",
					"shaderGLES",
					"94a02a629b60813c2dd80bdc6f8591ed.frag",
				],
				"size": 457,
				"sha256":
					"6c71667cd99dfa654e4f7cd53723fb3858429666ee73156b7595e4f0bc17d2b8",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"7b62e0164aa8c6ceb8bd36a82dd55572",
					"shaderGLES",
					"c09e5d3d13f2e00aa45deaecefe559c0.frag",
				],
				"size": 944,
				"sha256":
					"fcbfa88deea0250ecb2a0aaa3e3246300f077df0772a8be18d79f6ada99af66a",
			},
		],
		"images": [
			{
				"segments": [
					"AmazingFeature",
					"resource",
					"images",
					"Crayon-texture-360P.png",
				],
				"size": 145467,
				"sha256":
					"908efdb33e9cb6d5c5db8bee47c148667ca1ec30c574894601c7e5992090246b",
				"width": 360,
				"height": 360,
			},
		],
		"controller": {
			"segments": [
				"AmazingFeature",
				"effects",
				"LumiMatting",
				"js",
				"limi_matting.js",
			],
			"size": 23917,
			"sha256":
				"2af5432df6df0a6e8faa96ae14e46dcdc4f1ff338e3d56cb13640537ce5c7a6c",
		},
		"slider": "",
		"defaultValue": 0,
	},
] as const;
