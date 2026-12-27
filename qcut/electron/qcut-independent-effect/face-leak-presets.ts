export const FACE_LEAK = [
	{
		"family": "portrait-effect",
		"kind": "face-lens",
		"effectId": "7413730211969110537",
		"name": "漏光闪烁",
		"resourceId": "7413730211969110537",
		"packageHash": "bb0d36b449e1fd9795ff392f7b0da81f",
		"category": "5913750",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0,
		"extraControls": [
			{
				"key": "effects_adjust_luminance",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_size",
				"defaultValue": 0.33333333333,
			},
			{
				"key": "effects_adjust_color",
				"defaultValue": 0,
			},
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 81379,
			"sha256":
				"c87a66d091895b253241542da0848bdff6fe5c560edb48397ce19e08120f1885",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"351980a9bc60bc0e92bc7d91036d9023",
					"shaderGLES",
					"319607d537cf151e646073d749fc7928.frag",
				],
				"size": 1397,
				"sha256":
					"2eb094830548b43b4ba75dfce6d1f73d5f8e08ccdadae3cc0709b751c703458d",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"79ef99b5d89ec4806db7b7ef107b3c77",
					"shaderGLES",
					"14ae3352d560f419a1af7913acce1242.frag",
				],
				"size": 1650,
				"sha256":
					"6f040296b08f2f3648bd4b9373c53d19ab1ddc07aca512f8a1da208cc4234b81",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"e4776ead7c798280bae667e26c53f305",
					"shaderGLES",
					"2475e59b741b6aac0ee234db6667aea6.frag",
				],
				"size": 625,
				"sha256":
					"b94706a7ac530fba718d4afdd23fb71a36c646d86d747995b5239efbfc46806c",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"907529b0e706c933a656259400da709b",
					"shaderGLES",
					"863b9447a442739fb0c1dad65e1b3167.frag",
				],
				"size": 1979,
				"sha256":
					"cd6c4cf446c98f9d4902ca9f2702ae4cfe55d0362a74d7e5b3c281d4051c60b5",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"ffeee0aa1027c06e71085c9e5ea9b078",
					"shaderGLES",
					"fec6d58c265d2bbebb275e8eb3501968.frag",
				],
				"size": 2308,
				"sha256":
					"de5b811dd983912274941b20956855fd685f691df53716a46823db32a027f153",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"8e661387d6646e51141de64f97d208f2",
					"shaderGLES",
					"31ff90361ffa30b955d7654d52d5c6df.frag",
				],
				"size": 354,
				"sha256":
					"e2fb1529628b1a4d5168673ec66070e1c72010920a8bd08d2d3b9d67ad2b0d5b",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"c5f84397c32ea4df7abe0d477c5987e5",
					"shaderGLES",
					"dfd78af7290b98dcb887c5c7d20ae6be.frag",
				],
				"size": 1979,
				"sha256":
					"be634fa13d62d68621c6c81f3fdb9ab2c7153db8d04ebebeb0fceb938fdec440",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"c1655dab98e1e76f21117264aed66c9a",
					"shaderGLES",
					"46c38784d4fcd82ec9b11a39295cb7d1.frag",
				],
				"size": 1327,
				"sha256":
					"c96f5070e2618437861cf0b73711aeb738578017640e575b654533c770e753f6",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"b7db984aaebf4535ebbfd031b20ba75c",
					"shaderGLES",
					"5e87c049fc1ad0936b7037a346283b87.frag",
				],
				"size": 1327,
				"sha256":
					"3282ec1a576c3c6188c8d516a2ad5ad44da28e1ba455bac0a03232dfce91bbad",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"2def1654ec379842b15ecfba9c405a2e",
					"shaderGLES",
					"0f899557ad223bfe5bf8b24b94c41b2f.frag",
				],
				"size": 4826,
				"sha256":
					"165faca00364d817d89bce93540601bc90646a4376575d69733c25870424295f",
			},
		],
		"layout": "leak",
		"images": [
			{
				"segments": ["AmazingFeature", "image", "1_0000.png"],
				"size": 2128,
				"sha256":
					"d22f640424ebfdf754f94be0bbb2d795e88977be90ad6407ad21551bd2d80994",
				"width": 512,
				"height": 512,
			},
			{
				"segments": ["AmazingFeature", "image", "1_0002.png"],
				"size": 133072,
				"sha256":
					"958c31a88e53d9cc57e7833fee1b98655daf50530753aaa2e9038e12b1e9eea3",
				"width": 512,
				"height": 512,
			},
			{
				"segments": ["AmazingFeature", "image", "1_00018.png"],
				"size": 47205,
				"sha256":
					"5296dd9acbe7b61e90c8a3e353ff3c3d053ed76da34c8e53b28397cb1835e7a0",
				"width": 512,
				"height": 512,
			},
			{
				"segments": ["AmazingFeature", "image", "1_00019.png"],
				"size": 118866,
				"sha256":
					"a2b6db922b1c30f01ed29432b49bcfe3a52a496a11e398e18ce0757c41ab78e1",
				"width": 512,
				"height": 512,
			},
			{
				"segments": ["AmazingFeature", "image", "1_00033.png"],
				"size": 115054,
				"sha256":
					"aa9cb62ec11414cccccb8c8050481c7292fcffa0fa8afa32324cadc9d5403f11",
				"width": 512,
				"height": 512,
			},
			{
				"segments": ["AmazingFeature", "image", "1_00047.png"],
				"size": 127964,
				"sha256":
					"0d2e6916c2810f2483b85c7355641f3534d64c8763df1d920c75ca055de02168",
				"width": 512,
				"height": 512,
			},
		],
		"palette": [
			[0, 0],
			[2, 1],
			[18, 2],
			[19, 3],
			[31, 2],
			[33, 4],
			[46, 0],
			[47, 5],
		],
	},
] as const;
