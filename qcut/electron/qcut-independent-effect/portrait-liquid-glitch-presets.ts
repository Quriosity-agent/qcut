export const PORTRAIT_LIQUID_GLITCH = [
	{
		"family": "portrait-effect",
		"kind": "portrait-liquid-glitch",
		"effectId": "7399499074589740322",
		"name": "流体故障",
		"resourceId": "7287114240089920061",
		"packageHash": "29b7e89fe80d736174fb446806cbe1f8",
		"category": "40521",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_distortion",
		"secondaryDefault": 0.7,
		"extraControls": [
			{
				"key": "effects_adjust_horizontal_chromatic",
				"defaultValue": 0.8,
			},
			{
				"key": "effects_adjust_luminance",
				"defaultValue": 0.6,
			},
		],
		"controller": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 11903,
			"sha256":
				"d64a7ded5cb97ac293307058aaa8391ac0a5d3c96bddac5cd09c63a53fff3c2d",
		},
		"images": [
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"lumi_adjust",
					"resource",
					"lut_combine_all.png",
				],
				"size": 76712,
				"sha256":
					"3ff1a7881abaf33761eb0cea9d97bf29425561f2e2e41f845dee2ce1cda0af6a",
				"width": 289,
				"height": 374,
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"lumi_adjust",
					"image",
					"p1.png",
				],
				"size": 4243,
				"sha256":
					"29e6c25e52475c18ee40bca7c1d48243e2c690b550cea0a9564e45055eb9affa",
				"width": 256,
				"height": 100,
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"lumi_adjust",
					"image",
					"p2.png",
				],
				"size": 2336,
				"sha256":
					"12ff4090bbc48563f4fe2b4c44c1bfc055472e63322b03d5c5d1eff49d20c7a9",
				"width": 256,
				"height": 100,
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"lumi_adjust",
					"image",
					"n1.png",
				],
				"size": 4805,
				"sha256":
					"a57a9794516d5fc05795bd1fb0c75c8cb81ba32a19971653cb4fc0acc549a758",
				"width": 256,
				"height": 100,
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"lumi_adjust",
					"image",
					"n2.png",
				],
				"size": 969,
				"sha256":
					"8b968e783143b6b6ba0634f8eb7b1c2c484b25457c36139805626fda3272abf1",
				"width": 256,
				"height": 100,
			},
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "AEData.lua"],
			"size": 9785,
			"sha256":
				"87e5ab059ff80e37f3308993bdaf9c8d9ebf4ad1a7633a1a2704d892f428d023",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"87d7d427cdc34dc633d348a06c28ed5d",
					"shaderGLES",
					"ead0016f58193f2c0af257abc0835bdf.frag",
				],
				"size": 347,
				"sha256":
					"99826327c5f7ee098f7b6730f5e22aee5048daeafb2ad369c89c72770a849069",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"f33ddfc61c7fd9904ff84abe7efb9d4f",
					"shaderGLES",
					"7ce73d3601e3393d870be5d733413c0e.frag",
				],
				"size": 1975,
				"sha256":
					"42c62c8ef375d31bf091774a24026621077dc80f39d5c3283aca37f438e3d220",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"0811a3db86ccf12d5ef7bac4a52ca995",
					"shaderGLES",
					"c393f3699d1fa30c4260d12d4a3cc881.frag",
				],
				"size": 535,
				"sha256":
					"4bd43cc37d203b3564c62271f8e3e88570438d08d892c3817d45a4fbfdc69e97",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"3fa82ad9a432ecf7afa8c289a39812bf",
					"shaderGLES",
					"7cf6583f3e4d30a0d56248f5a1bd2ff5.frag",
				],
				"size": 374,
				"sha256":
					"e64dfe21db98368b4950fc92a17c007ee3b2c4d9e95d73a5b1af4b4889200b0a",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"0610336f2df2009dfd7907ed78ad71dc",
					"shaderGLES",
					"df0109fdbaf6f8bd03d53eb6c8814e43.frag",
				],
				"size": 1293,
				"sha256":
					"e9eb154772dccbe684ba491f64042c625c36c3fc512fd7113fecca7bc881380c",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"c5aaf1e8837d33c733af22571233819b",
					"shaderGLES",
					"873b299ae2a565e0432e3e28f7283408.frag",
				],
				"size": 13620,
				"sha256":
					"2df7c55380397c72b7b229ce3cef27858863b8dff42a8f7c76a4cf1de58b31ba",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"cdbdcf3432f0da858c7b71b8b234abe6",
					"shaderGLES",
					"ffd2f7c918acae699bb0fe3bcf11f972.frag",
				],
				"size": 5106,
				"sha256":
					"ebbbc7e6bc67520603369f4bb3926c0a87bd1e4505232fc3b01d55d1b5536fac",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"4aedacc73734ac81350d258a87ca059a",
					"shaderGLES",
					"3912db228faa6d70cc7f8c3b3f28e8f4.frag",
				],
				"size": 8491,
				"sha256":
					"008201f1ca34f1233e438656b0f858b51443d26aac8eb5e9247a43e8bd805883",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"9b333ec2fe48744cfbe2c0250b7b8fa7",
					"shaderGLES",
					"cd028c63ecd94098e5f7dc0e37a2d231.frag",
				],
				"size": 3107,
				"sha256":
					"f328b15e01336d1c98b69d4e9f24f9e6e1d4662d5391c82ee4127a235d786cbe",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"7581bdc8774cb79af1085c2d9630529d",
					"shaderGLES",
					"a249b45c394c59f8ea5a564a42b12c88.frag",
				],
				"size": 542,
				"sha256":
					"39ac733470147212c40708f50680f18e11ea7b0528e0adfd19f5402f4e0cf100",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"933d8c1b8045beb9763b9cc508dede50",
					"shaderGLES",
					"dc6bdd08e464a4abd48b5bad674cda04.frag",
				],
				"size": 1524,
				"sha256":
					"fa96cc354e3c51b6dd85ef29d9f61cde9f094338bf6ef13ffbaf88ea1ab61f6a",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"5e7fdc35c9543271a1c35eafd41dffc1",
					"shaderGLES",
					"b6333f03c7350a8f6d7e98595f901b71.frag",
				],
				"size": 1231,
				"sha256":
					"f2158f4d9a6d2eeea36e252055a6a69ec519d26fdbcb77addbd490e258cb2fa4",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"86af1dc1e509fa81db23dfb0b1bfad66",
					"shaderGLES",
					"2cd8ddb87b15ff9b67fa26a6e06aebdb.frag",
				],
				"size": 1364,
				"sha256":
					"04c261a4cbf7c54bb27418c4a178e671231399d14484a4eca19820e63e63334a",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"c1869a40c23d61b0a6e889ca74b73791",
					"shaderGLES",
					"dc196deb503328c92b755a7cc85885bb.frag",
				],
				"size": 1718,
				"sha256":
					"38be74c7c02098f120ea0aa9d0cc4c775e2ef92633b62555cecb2a988b466d7b",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"5e84158d72b3b728333e9af55f3a25dd",
					"shaderGLES",
					"e05fd2815c39d37b12ecb1b2333251dc.frag",
				],
				"size": 1427,
				"sha256":
					"4cfa9656f9d50300e50d03b73e319cc6f6925f0bdc14a5e886bc547ffcecfb6d",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"6a6bef5840d388d715f0b3c975cb0846",
					"shaderGLES",
					"2331ab1f8bef55634a91fce0400bb22b.frag",
				],
				"size": 1902,
				"sha256":
					"3f2026601a7c3a54876e56fbb49b9a2d3faa38d838e365a988d6f5daf0429024",
			},
		],
	},
] as const;
