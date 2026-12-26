export const PORTRAIT_PHANTOMS = [
	{
		"family": "portrait-effect",
		"kind": "portrait-phantom",
		"effectId": "7408090314738535680",
		"name": "幻影 I",
		"resourceId": "7212904257043829307",
		"packageHash": "0c887a70a880be9d09f6bebc79899b6c",
		"category": "40521",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 1,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 1,
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 5034,
			"sha256":
				"823b2e745bbf4f30b22ba154372380a3f8b4956085c2964b43e960cf3db3572f",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature_2",
					"Library",
					"ShaderData",
					"ee931289e457fcb0b8e453b70c008c0d",
					"shaderGLES",
					"6d4096782c4a203263870d324780a31a.frag",
				],
				"size": 264,
				"sha256":
					"9a675a3cb6ba3e7595659b78aa6a3870604452780493d6df005560db50a0f430",
			},
			{
				"segments": [
					"AmazingFeature_2",
					"Library",
					"ShaderData",
					"bf09cd492fff43852a46e26586399672",
					"shaderGLES",
					"d96ad2e53a372132715bddb122aca24e.frag",
				],
				"size": 312,
				"sha256":
					"e09abb94a598b522704d14692e313c85aa5f1fa54b6cd583c7ab2ba9cb03ac35",
			},
			{
				"segments": [
					"AmazingFeature_2",
					"Library",
					"ShaderData",
					"2eb62c77b00c80ffee708904827edbea",
					"shaderGLES",
					"b9f76a69f1ceedfd17f500c0d460764e.frag",
				],
				"size": 136,
				"sha256":
					"e8561a4c4871148a566e639f9280c4ddecbd59731707b5729d3645ac3670249e",
			},
			{
				"segments": [
					"AmazingFeature_2",
					"Library",
					"ShaderData",
					"453dfd3e9e746b7e30a78f04055ea8d1",
					"shaderGLES",
					"a947b068257f41f85ad0f41b38620b56.frag",
				],
				"size": 297,
				"sha256":
					"d0e29ab641a7b2673d3f8100f760aae45555c0f806ff850a2cb778bbe5acc62a",
			},
		],
		"ratios": [0.85, 0.78],
		"controller": {
			"segments": ["AmazingFeature_2", "lua", "SeekModeScript.lua"],
			"size": 5034,
			"sha256":
				"fce2c82bced47d3d34f7575492f62f22bbd09f0e5f2e6d249f9bf70b05e98c64",
		},
	},
] as const;
