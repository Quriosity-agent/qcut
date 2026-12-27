export const PORTRAIT_SHARDS = [
	{
		"family": "portrait-effect",
		"kind": "portrait-shards",
		"effectId": "7399499231557422371",
		"name": "碎片分身",
		"resourceId": "7207691092655870523",
		"packageHash": "cbddc1407868741c5f0c8011be436595",
		"category": "40521",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_range",
		"defaultValue": 0.1,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.95,
		"extraControls": [
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0,
			},
		],
		"controller": {
			"segments": ["amaz", "lua", "SeekModeScript.lua"],
			"size": 5736,
			"sha256":
				"8a9d4ae17ed014e988eaef82c946723ad435f07318d4b78d8c5f16937461e3c1",
		},
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 15293,
			"sha256":
				"688529c41579b483b2f515965fc55454cdbb5fc651b52de6df9408c26704f8c8",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"f05789e9e5979ee7406c6025f68483b8",
					"shaderGLES",
					"6b63fe7bcb06e5285529b1433ef7502f.frag",
				],
				"size": 1992,
				"sha256":
					"2816f38b3368f8d483caaddc221ffc786d0eb63721ef46b5d5c5a2076bcaad3b",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"7fed37d219a676c5169e078d96e139c6",
					"shaderGLES",
					"ff3d705ea70bcac88f59c6ca2c2f1b20.frag",
				],
				"size": 1145,
				"sha256":
					"4c3bed1ded5a661a9c921d7d1374f0af4041b3d806f52e52e6edda7316c6f6c6",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"56c08912709dfae7355ada3a93341dc4",
					"shaderGLES",
					"3be51a15fc37ef79f6d738968d8c1c00.frag",
				],
				"size": 1896,
				"sha256":
					"b8735bbed30b31bb38784afbc801e1445c657dddfb6af7a061100a6a48575d4f",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"d4c1809bef45a33e1eeb8dac61e7864f",
					"shaderGLES",
					"170e5ebca3fe19bd9d4fe3e7747173bc.frag",
				],
				"size": 1176,
				"sha256":
					"254342bca44050a7a3f9d46970def4cb8aa1cca9f26734246695bf9558c9dc24",
			},
			{
				"segments": [
					"amaz",
					"Library",
					"ShaderData",
					"bd7eadb2596222cf0fe1d49bed98faeb",
					"shaderGLES",
					"fd827718508b8a89f37a7c3906a60433.frag",
				],
				"size": 1981,
				"sha256":
					"21f6bb4f7f0e4ec489318500268a99c5167eed6d66e25c9d85c106047254b1c5",
			},
		],
		"mesh": {
			"segments": ["AmazingFeature", "mesh", "MESH.mesh"],
			"size": 2100905,
			"sha256":
				"34e4bed136db0d03aa14aa829b1e63660407e88b72bfb902b23aeab206478db8",
		},
		"poses": [
			{
				"segments": [
					"AmazingFeature",
					"texture",
					"vertex_animation_textures1_pos_EXR.texture",
				],
				"size": 2949886,
				"sha256":
					"d40b32ab315a8f4fa00ceea451100de7d6d83540bc8d9b093bdbcb72c6a3068f",
			},
			{
				"segments": [
					"AmazingFeature",
					"texture",
					"vertex_animation_textures1_rot_EXR.texture",
				],
				"size": 2949886,
				"sha256":
					"e2a31304374ba441e5ba1baf90c45bdca3aff47a542375c8a71da67c2a87f399",
			},
		],
	},
] as const;
