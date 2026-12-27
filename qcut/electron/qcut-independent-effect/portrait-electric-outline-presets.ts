export const PORTRAIT_ELECTRIC_OUTLINE = [
	{
		"family": "portrait-effect",
		"kind": "portrait-electric-outline",
		"effectId": "7408091292212710671",
		"name": "电光描边 II",
		"resourceId": "7265989852099777061",
		"packageHash": "9bd706f2bfe21a329437a2a4d870fd75",
		"category": "34207",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_luminance",
		"defaultValue": 0.75,
		"secondarySlider": "effects_adjust_distortion",
		"secondaryDefault": 0.65,
		"extraControls": [
			{
				"key": "effects_adjust_size",
				"defaultValue": 0.75,
			},
			{
				"key": "effects_adjust_color",
				"defaultValue": 0.11,
			},
			{
				"key": "effects_adjust_range",
				"defaultValue": 0.2,
			},
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.7,
			},
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 0.7,
			},
		],
		"controller": {
			"segments": ["AmazingFeature", "js", "limi_test.js"],
			"size": 22750,
			"sha256":
				"a1b35fcb7350b90ac6de49398fefca888531dc9cb325bc47e7ebf9e2a641ade7",
		},
		"images": [
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"saber",
					"image",
					"lut_combine_all.png",
				],
				"size": 76712,
				"sha256":
					"3ff1a7881abaf33761eb0cea9d97bf29425561f2e2e41f845dee2ce1cda0af6a",
				"width": 289,
				"height": 374,
			},
			{
				"segments": ["AmazingFeature", "image", "color.png"],
				"size": 4594,
				"sha256":
					"c4d511d76fe69bdb26182cf0f7450dfbade7b1d7a9862e717060a6a32637bf54",
				"width": 200,
				"height": 20,
			},
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 8280,
			"sha256":
				"ccfc99a9c74ef220c5ae97a794677ce5e9ad6d1fdf4263c2a0206a5085c03efe",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"30dbc110c2783ead65971613c9b8f24c",
					"shaderGLES",
					"e4d80a1fa91f7e378444f690e8bef49b.frag",
				],
				"size": 8548,
				"sha256":
					"c115ff2bb14721ae7d31cb2973580d3f6017835ff9e1d3568a087b3c92bc2c03",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"5f6fb24a0fe95a56dfa7fe99435c8581",
					"shaderGLES",
					"b32328c5c4874d697cc349ed9266bb1f.frag",
				],
				"size": 841,
				"sha256":
					"3f9da76eaede403cad0ef93fe2fc09ef0b3415174b5550d9bd33c07e60ddd4ff",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"ba0bae1b25f777dd42194d56eeefd231",
					"shaderGLES",
					"f443e469ac80fcee48f8c3a891014a2f.frag",
				],
				"size": 5285,
				"sha256":
					"ab7766b8cbcdec1aa3d4ce8bd46da4ef93628b0571d29ef392e07578aa7c44f3",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"0f70dd5a65ddcd31d226e7c199e5892d",
					"shaderGLES",
					"c39fb0b7a4bc569c286e100b724f6ac2.frag",
				],
				"size": 209,
				"sha256":
					"e7f1bfa9338e14a66b04b6dd4deb763b346111041f8f634374c194e0f5f8ceec",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"e5e3d3a19f93d6aa5ccf1025cab8dd71",
					"shaderGLES",
					"fda4b49df68d51c326c802c3e30d3cc1.frag",
				],
				"size": 4074,
				"sha256":
					"d08d744bd8110cd3e281c2c3dd315295571f29347131fbc7a46ce54bcb88b6fc",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"bc2ee05d0f0c8329f9ce4b967e99ca75",
					"shaderGLES",
					"d537a1aa7bc2e866e0166d39b856f444.frag",
				],
				"size": 8685,
				"sha256":
					"f9c50e9f04911d0a1eb2372a2fee9d824bf8cb262b6b0b006543c37908565fe5",
			},
		],
	},
] as const;
