export const SEEK_RETRO_PRESETS = [
	{
		"family": "seek",
		"kind": "quality-90",
		"effectId": "7399492434700422434",
		"name": "90s画质",
		"resourceId": "6760946510910722564",
		"packageHash": "e03106b5eeefb8e6674e7506d1c91d41",
		"category": "7731",
		"vip": false,
		"slider": "effects_adjust_filter",
		"defaultValue": 1,
		"secondarySlider": "effects_adjust_sharpen",
		"secondaryDefault": 0.63,
		"extraControls": [
			{
				"key": "effects_adjust_horizontal_chromatic",
				"defaultValue": 0.58,
			},
			{
				"key": "effects_adjust_vertical_chromatic",
				"defaultValue": 0.51,
			},
		],
		"fragment": {
			"file":
				"amazingfeature/Library/ShaderData/7d6bf4e8a8d08c14f74855bedc407eda/shaderGLES/08f830e778467a3a215407524f211041.frag",
			"size": 1436,
			"sha256":
				"81a22d1ff1f3529686d0672323bb9e286d82b70204d803a2a818da65026e8a02",
		},
		"stages": [
			{
				"file":
					"amazingfeature/Library/ShaderData/548292b507fbba2f427840c2bfb3c687/shaderGLES/a2068228545aefec8b615b24e706938f.frag",
				"size": 1202,
				"sha256":
					"077f4d4954177c9888911204471f9a47274cc8e529101ee036197f3f29525751",
			},
			{
				"file":
					"amazingfeature/Library/ShaderData/f7ad0b3b0b07787a1a47d5a778152a5a/shaderGLES/e03539c4800c6a761f7bd7a728cfb4a2.frag",
				"size": 611,
				"sha256":
					"19f96cd1f222bcae51ab732ade31af07bfa61208dd9d3e5687a7015ca38d8813",
			},
		],
		"textures": [
			{
				"name": "filter.png",
				"file": "amazingfeature/texture/filter.png",
				"size": 65945,
				"sha256":
					"b0dfaecd382c57474618927e252e5590cd56ad2c486836fe9f03d133a0162c10",
				"width": 512,
				"height": 512,
			},
		],
	},
	{
		"family": "seek",
		"kind": "paper-frame",
		"effectId": "7399495127242198312",
		"name": "纸质边框 II",
		"resourceId": "6844832937272152589",
		"packageHash": "3ed54a7c09a7c3d968ce0576afc8296c",
		"category": "7735",
		"vip": false,
		"slider": "",
		"defaultValue": 0,
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/aa47cebd970b0175cbdc2c8b6f924080/shaderGLES/463f7e5393717f0d9dc587e609a34e23.frag",
			"size": 11124,
			"sha256":
				"a39c80e7c9c013e89ad94b372ba557dfd4f315c91b75bbe8b1f7d721dcb31f93",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/62500cf080c0691265a6d893e59faf80/shaderGLES/6966ad96eac372ac62c04e1cd6f2a7ae.frag",
				"size": 11841,
				"sha256":
					"aa23c3958f5bcf052c86b680bd99f742c45b1db5a4d8dda79df654c71cf3a356",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/6ce4c15d7c3d419ec7176f2077de1499/shaderGLES/11a26ae84204cd6a0ba25144b0443382.frag",
				"size": 11841,
				"sha256":
					"aa23c3958f5bcf052c86b680bd99f742c45b1db5a4d8dda79df654c71cf3a356",
			},
		],
		"textures": [
			{
				"name": "a0.png",
				"file": "AmazingFeature/image/a0.png",
				"size": 384,
				"sha256":
					"9860c0894fd0ad11e8c59e60bc5126572fbce8eebd60a1635ab7f1b4c8a60981",
				"width": 180,
				"height": 320,
			},
		],
		"streams": [
			{
				"fps": 1,
				"strips": [
					{
						"directory": "AmazingFeature/image",
						"prefix": "1-1-",
						"frames": 1,
						"width": 720,
						"height": 720,
						"size": 92197,
						"sha256":
							"2ca76ea31995164f7ed5a86bd0231397e5b7a1eb8e8e92b04f25b9782a39ad8a",
						"startIndex": 1,
					},
					{
						"directory": "AmazingFeature/image",
						"prefix": "3-4-",
						"frames": 1,
						"width": 720,
						"height": 960,
						"size": 107791,
						"sha256":
							"181522bf1eceb29f7f998ee67968b8ae831898baaad7d6e0502a43d597ad3342",
						"startIndex": 1,
					},
					{
						"directory": "AmazingFeature/image",
						"prefix": "4-3-",
						"frames": 1,
						"width": 960,
						"height": 720,
						"size": 139164,
						"sha256":
							"98b033a31abce86e7bee00c6214a040f971c70c10ed8388facfd96f1039e9a28",
						"startIndex": 1,
					},
					{
						"directory": "AmazingFeature/image",
						"prefix": "9-16-",
						"frames": 1,
						"width": 720,
						"height": 1280,
						"size": 148769,
						"sha256":
							"8934bd49009c410208c645cd356ed9e60c0c684965adfc90dbc5d09648788ff2",
						"startIndex": 1,
					},
					{
						"directory": "AmazingFeature/image",
						"prefix": "16-9-",
						"frames": 1,
						"width": 1280,
						"height": 720,
						"size": 148037,
						"sha256":
							"acee5ae93e334a84543edad99d78fb2e30e24aa816f0b092fc8836fb47718310",
						"startIndex": 1,
					},
				],
			},
			{
				"fps": 1,
				"strips": [
					{
						"directory": "AmazingFeature/image",
						"prefix": "1-1-",
						"frames": 1,
						"width": 720,
						"height": 720,
						"size": 135212,
						"sha256":
							"544cae70d439f537a90bfc036afeef6f1ca7a58f38a1f2c9abcdba78d65899fa",
						"startIndex": 2,
					},
					{
						"directory": "AmazingFeature/image",
						"prefix": "3-4-",
						"frames": 1,
						"width": 720,
						"height": 960,
						"size": 155249,
						"sha256":
							"44c98e2a58bb3bc0f2ffaeb88cf92c727e9c2ab7ce02d493a28133ed628cf30a",
						"startIndex": 2,
					},
					{
						"directory": "AmazingFeature/image",
						"prefix": "4-3-",
						"frames": 1,
						"width": 960,
						"height": 720,
						"size": 142949,
						"sha256":
							"cd8ded8c6282ba1245dedaa880a1b2e51c676ca1fa4b3f575c9148513c826926",
						"startIndex": 2,
					},
					{
						"directory": "AmazingFeature/image",
						"prefix": "9-16-",
						"frames": 1,
						"width": 720,
						"height": 1280,
						"size": 194894,
						"sha256":
							"8dfea23c91c59ee4de4bdad6543eac9555dbf7c5a68ef0984bad02f8c919d312",
						"startIndex": 2,
					},
					{
						"directory": "AmazingFeature/image",
						"prefix": "16-9-",
						"frames": 1,
						"width": 1280,
						"height": 720,
						"size": 190029,
						"sha256":
							"d44d1bcfd65f2edabadbad3be71412e59eedcccc63b389704d3d9b9ca3a27f74",
						"startIndex": 2,
					},
				],
			},
		],
	},
	{
		"family": "seek",
		"kind": "tape-grain",
		"effectId": "7399496774550834432",
		"name": "录像带 II",
		"resourceId": "6771299859803673101",
		"packageHash": "6dd03804a204cfa2be408e88d122b35d",
		"category": "39264",
		"vip": false,
		"slider": "effects_adjust_noise",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_texture",
		"secondaryDefault": 0.5,
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/46f659cc1bc5a9fc2c5cb08469c1faec/shaderGLES/649715b3dcc626740ca95b34ee8dae28.frag",
			"size": 1137,
			"sha256":
				"2436b8aea7027acda3f4f149269d92a02ffb8782cf746c58afb296c24e57cd63",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/c1b39f4c4caae6795ba0d7446a2e919e/shaderGLES/d8070fb0f601ea58f12953260e9c406b.frag",
				"size": 11756,
				"sha256":
					"980005db09ff06327d1f8142a8c7821787fad30d24bc9e56022742bf812331b2",
			},
		],
		"textures": [],
		"streams": [
			{
				"fps": 5,
				"indexed": true,
				"strips": [
					{
						"directory": "AmazingFeature/image",
						"prefix": "1-1-",
						"frames": 18,
						"width": 360,
						"height": 360,
						"size": 171858,
						"sha256":
							"23e398961041cf55e30c3a813fd3b65f32dabf09a3bde1a6ca14cdfb8dd73fd8",
						"startIndex": 1,
					},
					{
						"directory": "AmazingFeature/image",
						"prefix": "3-4-",
						"frames": 18,
						"width": 360,
						"height": 480,
						"size": 191630,
						"sha256":
							"dbcd474b26f806e5e1a437909c2e6e48775a342793cb0e9a3c21cc5027e0c4fb",
						"startIndex": 1,
					},
					{
						"directory": "AmazingFeature/image",
						"prefix": "4-3-",
						"frames": 18,
						"width": 480,
						"height": 360,
						"size": 203932,
						"sha256":
							"57a1e1ff89bc1551ef12db4b1152da69661796a43d738fb58c3a0392b306a3e2",
						"startIndex": 1,
					},
					{
						"directory": "AmazingFeature/image",
						"prefix": "9-16-",
						"frames": 18,
						"width": 360,
						"height": 640,
						"size": 204929,
						"sha256":
							"0a7df5583685bdf506038326d4b5bc8dd4c7778f1e876fac4e3ae07cb09df2c4",
						"startIndex": 1,
					},
					{
						"directory": "AmazingFeature/image",
						"prefix": "16-9-",
						"frames": 18,
						"width": 640,
						"height": 360,
						"size": 238019,
						"sha256":
							"5627154ba148e9617a180613ad33e7ff6901aacee11546686162ba736cd36e8e",
						"startIndex": 1,
					},
				],
			},
		],
	},
	{
		"family": "seek",
		"kind": "surveillance",
		"effectId": "7399492489352088832",
		"name": "监控",
		"resourceId": "6773542922030682632",
		"packageHash": "50758b5bc70218ff9055145e07ebcbdb",
		"category": "39264",
		"vip": false,
		"slider": "effects_adjust_range",
		"defaultValue": 1,
		"secondarySlider": "effects_adjust_texture",
		"secondaryDefault": 0.4,
		"extraControls": [
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 0.4,
			},
		],
		"fragment": {
			"file":
				"amazingfeature/Library/ShaderData/594d8bf083e0d3585e3907fd26312a01/shaderGLES/751d74337c14f0ad4acdefba9dbbd0a3.frag",
			"size": 11398,
			"sha256":
				"87f7a7dbc25bdd1471466d8e1a5a95d32ec2e5b8ad7ddeacfeb16a57443c61d6",
		},
		"stages": [
			{
				"file":
					"amazingfeature/Library/ShaderData/74ee25385abf89a1cad13727c0830853/shaderGLES/0abfde716cc299a3f89dd35d918b4e2e.frag",
				"size": 11735,
				"sha256":
					"c94c32497176f7f3b90de1bee4a9e375072499e361d7de1e6f37e12d1c90ad7b",
			},
			{
				"file":
					"amazingfeature/Library/ShaderData/6bbd0d0115edb7ce37452f197353015c/shaderGLES/283f1d07c901a345a54482606cbac9a3.frag",
				"size": 1065,
				"sha256":
					"7ff36783e2780af628cfa4455942f21150731dec14a44bc5d1da2359e47c3640",
			},
			{
				"file":
					"amazingfeature/Library/ShaderData/ba065ae0c126ae76011eec713222ad4c/shaderGLES/a724f5987c69c23dd439f6d2c0adb61e.frag",
				"size": 1092,
				"sha256":
					"e55692e86991399f556606d4dd9ba1ca700390150ef8b9fdcd8ef05d3f0ead95",
			},
		],
		"textures": [
			{
				"name": "clipname1_000.png",
				"file": "amazingfeature/image/clipname1_000.png",
				"size": 39978,
				"sha256":
					"54e5c8cb0167e4e96e02f9e255e0422b49840d90e14d1578d0b323405709acd6",
				"width": 720,
				"height": 720,
			},
		],
		"streams": [
			{
				"fps": 5,
				"indexed": true,
				"strips": [
					{
						"directory": "amazingfeature/image",
						"prefix": "1-1-",
						"frames": 18,
						"width": 720,
						"height": 720,
						"size": 103807,
						"sha256":
							"616848f8dd347afb8d57462ea94191ed1af27cd879c134c51714b8007e48030b",
						"startIndex": 1,
					},
					{
						"directory": "amazingfeature/image",
						"prefix": "3-4-",
						"frames": 18,
						"width": 720,
						"height": 960,
						"size": 105359,
						"sha256":
							"b95d9dba4172a1a30243ebd2e0453a8da78eeed54c02a487ae7b78967052a0c6",
						"startIndex": 1,
					},
					{
						"directory": "amazingfeature/image",
						"prefix": "4-3-",
						"frames": 18,
						"width": 960,
						"height": 720,
						"size": 101155,
						"sha256":
							"60efe4bcf889092d0ce665c7810fd04b546f9816b6649f1f5af1b3cde8b5adcf",
						"startIndex": 1,
					},
					{
						"directory": "amazingfeature/image",
						"prefix": "9-16-",
						"frames": 18,
						"width": 720,
						"height": 1280,
						"size": 115372,
						"sha256":
							"61370a9eb2be68302f96c489d0bb5319545f53f286727227381322fbeaff9c10",
						"startIndex": 1,
					},
					{
						"directory": "amazingfeature/image",
						"prefix": "16-9-",
						"frames": 18,
						"width": 1280,
						"height": 720,
						"size": 106958,
						"sha256":
							"9218a60fc261ec1cf9a5cf43190864598a6fb79669804fbf513fa7f231da35cf",
						"startIndex": 1,
					},
				],
			},
		],
	},
] as const;
