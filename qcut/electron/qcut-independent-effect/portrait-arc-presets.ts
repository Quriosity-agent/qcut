export const PORTRAIT_ARCS = [
	{
		"family": "portrait-effect",
		"kind": "portrait-arc",
		"effectId": "7399498637430115636",
		"name": "背景氛围II",
		"resourceId": "7007713075486790152",
		"packageHash": "324a58c1b5ff58405271dd6c09dac7b2",
		"category": "34204",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_color",
		"secondaryDefault": 1,
		"script": {
			"segments": ["cleanAvatar3D", "lua", "anim", "SeekModeScript.lua"],
			"size": 9680,
			"sha256":
				"a1d354dca1ec73fa4cafa43f2e376f92ca201ded9ba80ef70bfa0115cd0e2ed9",
		},
		"shaders": [
			{
				"segments": [
					"cleanAvatar3D",
					"Library",
					"ShaderData",
					"7c79d00806a0961ee6a55c716cb250a4",
					"shaderGLES",
					"e7bff620dbc208f42f0c922687004cd7.frag",
				],
				"size": 245,
				"sha256":
					"455f68cf44860f3634f4426e480a0e90d81dcfb5b836de8c227bbf5fa5755075",
			},
			{
				"segments": [
					"cleanAvatar3D",
					"Library",
					"ShaderData",
					"b3adaba2b8f386d1ba2471ccd1452409",
					"shaderGLES",
					"e9c3a8a60c14ddaf4fab77d1b93529c1.frag",
				],
				"size": 1626,
				"sha256":
					"effbd2b78a25de3a417162ea55c7a1b4f7f68807ec9f1a40aa0bdaab1a31f5f9",
			},
			{
				"segments": [
					"cleanAvatar3D",
					"Library",
					"ShaderData",
					"24dd67fa0aef756a2d5d68d31a2c6425",
					"shaderGLES",
					"4b4cc2fcec15366fa71df2ac6878803d.frag",
				],
				"size": 1641,
				"sha256":
					"9e9872a216a4ed3f5c05940887806ac64994c8b36441655a73a8a503938265b9",
			},
			{
				"segments": [
					"cleanAvatar3D",
					"Library",
					"ShaderData",
					"5056ea598c3a2bf902ae7944e9b216e2",
					"shaderGLES",
					"235a238be17f3d38c6472903a624723f.frag",
				],
				"size": 317,
				"sha256":
					"4e6098bea8b0a1db3619f8e3a512de6addec075ba0c0b67a39723583999f0ca1",
			},
			{
				"segments": [
					"cleanAvatar3D",
					"Library",
					"ShaderData",
					"aa3f1c70390d9f30e9095029544b7e8a",
					"shaderGLES",
					"9cde783afca15924d9b764d19625d3bd.frag",
				],
				"size": 468,
				"sha256":
					"f186f2b8ab4600549e45488ad11ab920004bf652e020e1e230286e82499131c8",
			},
			{
				"segments": [
					"cleanAvatar3D",
					"Library",
					"ShaderData",
					"53e3f1a89149cdd248ec00107b2a2551",
					"shaderGLES",
					"4eb1d5eb59c5d20217a1a8189f3e8c27.frag",
				],
				"size": 827,
				"sha256":
					"a7f9d997d07d1870acf77442451b8210af01398ed56fc56d00a3149f22b97c2d",
			},
			{
				"segments": [
					"cleanAvatar3D",
					"Library",
					"ShaderData",
					"0a0e3cef917dfe53b90cd5fb170f9971",
					"shaderGLES",
					"65d82ade16f0e0fb9a2477de9dac6975.frag",
				],
				"size": 10117,
				"sha256":
					"56f13637e1928617187a7ed3755478f3b856c6dc207ed2edf394550092dbbd9c",
			},
			{
				"segments": [
					"cleanAvatar3D",
					"Library",
					"ShaderData",
					"54ee99a252da314d01e3dcf450eb15b6",
					"shaderGLES",
					"65a67ef230928c8e27d5d41446fd27f4.frag",
				],
				"size": 1064,
				"sha256":
					"b22960b16b8977888dc4d115dcb1a37a3c3ad75e53b2c0c8e56c8cf16e64fa81",
			},
		],
		"streams": [
			{
				"fps": 16,
				"strips": [
					{
						"directory": "cleanAvatar3D/seq/6-zc_2",
						"prefix": "6-zc_",
						"digits": 5,
						"width": 180,
						"height": 320,
						"frames": 23,
						"size": 664189,
						"sha256":
							"39a32cf0a27676e859307a293cff54b2b8cbeb31ae5b96b6699587ce5886f48f",
					},
				],
			},
		],
	},
] as const;
