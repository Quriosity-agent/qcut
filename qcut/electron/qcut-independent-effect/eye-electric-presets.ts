export const ELECTRIC_EYES = [
	{
		"family": "face-prop",
		"kind": "face-eyes",
		"effectId": "7399499074589707554",
		"name": "电光眼",
		"resourceId": "7106778883143242271",
		"packageHash": "cceb8598719622285da950ca1b11569b",
		"category": "34205",
		"vip": true,
		"slider": "effects_adjust_color",
		"defaultValue": 0.25,
		"secondarySlider": "effects_adjust_range",
		"secondaryDefault": 1,
		"extraControls": [
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 0.25,
			},
			{
				"key": "effects_adjust_filter",
				"defaultValue": 1,
			},
		],
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"layout": "electric",
		"surfaces": [
			{
				"segments": ["AmazingFeature", "mesh", "normalMesh0_1652855121.mesh"],
				"size": 9943,
				"sha256":
					"ef0d442255642115abf26ac2babdc772fd1b0c6c9c1ba4d6c5e79c59b9f5f524",
			},
			{
				"segments": ["AmazingFeature", "mesh", "normalMesh1_1652855121.mesh"],
				"size": 9941,
				"sha256":
					"debd04527dd78e6bc2853ca500cb7514187f3e6d1df3ffbed5aedadb9c6f4ed4",
			},
			{
				"segments": ["AmazingFeature", "mesh", "normalMesh3_1652862532.mesh"],
				"size": 9941,
				"sha256":
					"e8429fc47a20818104f21bcadafebfb796e927816ecd5843764fe7e4e53cc35e",
			},
		],
		"dependencies": [
			{
				"segments": ["AmazingFeature", "main.scene"],
				"size": 26780,
				"sha256":
					"b3c2d5e5b55cd0fc26c6904f1644c9862f7d391b40a9214476bc0bd6f71227e7",
			},
			{
				"segments": ["AmazingFeature", "seq", "Aniseq_1652863296.seq"],
				"size": 7063,
				"sha256":
					"7a88f8cab3b4395d2fc366bb39bfe7b40a608d9e58dcfa417696e42155e32cf2",
			},
			{
				"segments": ["AmazingFeature", "seq", "Aniseq_1652859395.seq"],
				"size": 7063,
				"sha256":
					"7cde8a8670dcc60e5b94ab726340ef83159a53c6fab8e5d47026fae2b49b86f8",
			},
			{
				"segments": ["AmazingFeature", "seq", "Aniseq_1652868328.seq"],
				"size": 9751,
				"sha256":
					"5a35e9cffcdc86776ffc122f426ceb544f4278d65e40f5a23bfcbf1788df1395",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"4c4030708f102de5fabde11ccacb2cfb",
					"shaderGLES",
					"47b0b036ceaf84dd72ce26d2845ec2aa.frag",
				],
				"size": 14587,
				"sha256":
					"5fcca0e8bcd9123c333778701b286d7a0b89f22a7e60908460a8417a87929fd7",
			},
		],
		"sceneDefaults": [0, 1, 0.5, 0],
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 1685,
			"sha256":
				"d1fb8a03f3022cd72a5022c88d58800c98a4453a0c52bee8ad8d55030c6c77cb",
		},
		"mesh": {
			"segments": ["AmazingFeature", "mesh", "eye_part_faceu2992_mesh.mesh"],
			"size": 35241,
			"sha256":
				"9b7918cdbf09e8e4df96387216c978b8ad16d84ddb4772c5976fd2b12edfc0d4",
		},
		"images": [
			{
				"segments": ["AmazingFeature", "image", "weayhsbl_1652864215.png"],
				"size": 41827,
				"sha256":
					"df94e97ca1f0fb8469dbb1ed915644d27f5093e55043ae595909621c4e1dfcc9",
				"width": 900,
				"height": 460,
			},
			{
				"segments": ["AmazingFeature", "image", "filter.png"],
				"size": 247943,
				"sha256":
					"bf07eb3e12b8b1bf96b1708aef8bc959b66a47233c8e8e8bc4895324a5f37b91",
				"width": 512,
				"height": 512,
			},
			{
				"segments": ["AmazingFeature", "image", "col2.png"],
				"size": 322,
				"sha256":
					"46afe6179638b8f709b276ec9f6ffabb2f6f028c2677ae2d1fb33180e2b5a28e",
				"width": 180,
				"height": 1,
			},
		],
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"875c6a6f545fa84c8176beea059f4a05",
					"shaderGLES",
					"cf55e34b5d185618833668234db6a4bf.frag",
				],
				"size": 1355,
				"sha256":
					"42bce4be4446d1f8cd44ad85af569fd7f926ef99552210c15b9fd21dddde755c",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"c0bfa682746faa4361d30d877216b8c3",
					"shaderGLES",
					"a06d4a8db30d056ec91e2ea595b96757.frag",
				],
				"size": 1060,
				"sha256":
					"43e39e509dd0a6606cfaf206d231c37afb1f311a5e93d05e8807b8050fa679e1",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"a045f84af1939ca2c5d468c147d8d800",
					"shaderGLES",
					"b049675f8e441ae52ca7347d445bb3f8.frag",
				],
				"size": 14877,
				"sha256":
					"cfca2ae7c64cf3bb9342265c79e48de09abdb9431a8daae0fc2c2b41e8983aed",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"aa79c66cb11d68f335a75e909946c994",
					"shaderGLES",
					"724b5ab612ca7620473b1af685597486.frag",
				],
				"size": 1988,
				"sha256":
					"399fccaa4387cbf04d9e56b337da6e9fa2a2169fc856d7af0c1e9c73881fc6c4",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"3b8980b9c1dbf93f0edb4b891c613582",
					"shaderGLES",
					"fdf47b6bd7eb87e4cceadf8ea8746851.frag",
				],
				"size": 1605,
				"sha256":
					"998b453d60bfe26f244ab1ff73b9816d34a0a2a6c258b0cafe0564d90e8155b0",
			},
		],
		"streams": [
			{
				"fps": 30,
				"paletteAlpha": true,
				"strips": [
					{
						"directory": "AmazingFeature/Aniseq_1652863296",
						"prefix": "Aniseq_1652863296_",
						"startIndex": 0,
						"digits": 3,
						"frames": 20,
						"width": 100,
						"height": 1000,
						"size": 165073,
						"sha256":
							"33400f2bdb22f1a7685376ab6b9267a49ffef14b3c84aebb7b164d8f360a19a9",
					},
				],
			},
			{
				"fps": 30,
				"paletteAlpha": true,
				"strips": [
					{
						"directory": "AmazingFeature/Aniseq_1652859395",
						"prefix": "Aniseq_1652859395_",
						"startIndex": 0,
						"digits": 3,
						"frames": 20,
						"width": 100,
						"height": 1000,
						"size": 217077,
						"sha256":
							"481b2bbae563766e3c7838462ce01b14406e737686b4f5feb1bb272c1139ce29",
					},
				],
			},
			{
				"fps": 25,
				"hold": true,
				"paletteAlpha": true,
				"strips": [
					{
						"directory": "AmazingFeature/Aniseq_1652868328",
						"prefix": "Aniseq_1652868328_",
						"startIndex": 0,
						"digits": 3,
						"frames": 28,
						"width": 400,
						"height": 215,
						"size": 473790,
						"sha256":
							"9be3881171ccc6df5d73243232d500211a249510605870c7604abe80a6f7ce98",
					},
				],
			},
		],
	},
] as const;
