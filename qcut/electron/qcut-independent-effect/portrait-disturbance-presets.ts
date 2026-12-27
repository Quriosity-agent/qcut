export const PORTRAIT_DISTURBANCE = [
	{
		"family": "portrait-effect",
		"kind": "portrait-disturbance",
		"effectId": "7517219451071204647",
		"name": "空间扰动",
		"resourceId": "7517219451071204647",
		"packageHash": "8d78ae0551cdb99f9d9f6cccd241b748",
		"category": "5913750",
		"vip": true,
		"defaultDurationMs": 2000,
		"requiresMatte": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_distortion",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_luminance",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_color",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 1,
			},
		],
		"controller": {
			"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiManager.lua"],
			"size": 20798,
			"sha256":
				"52db2ed439efec7c7d51ab6878561465101710bba06e1e3e235534899d7df31a",
		},
		"script": {
			"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiExportData.lua"],
			"size": 16046,
			"sha256":
				"e6cd8646e1da9cf1625bcb2433c2d8513aebd3d41b765ea8a05406ce3968dea2",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiPortraitEraser",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"0963745cc6e4fc17b0efc2f74765a157.frag",
				],
				"size": 339,
				"sha256":
					"288f1cf1160419d4e66ae6df30f0784b4a3fefff9a5e3bc4ca3aad5bcc81e2b4",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiPortraitEraser",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"1f7ce5aa556f9e41cb66d1f700405056.frag",
				],
				"size": 1586,
				"sha256":
					"28bd08a9968e79c883598295f26e816bdf6f5b59e4748227e5faf7be8ab6546a",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiPortraitEraser",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"3fa7117961fc2554db9e048d335166a0.frag",
				],
				"size": 618,
				"sha256":
					"2243eb7ef1c30f0520cf2b39f889c2b9fdf20ebfd45f3f4b7490cf571cb722b2",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiPortraitEraser",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"4d2e5f28595ebadb4268d9e1b24ed8af.frag",
				],
				"size": 1227,
				"sha256":
					"6c6eb0b7a0fa15b572f0ccf78733e1a4e0fa2d46a1695a77fb556d30abdaf85b",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiPortraitEraser",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"51293d122f0a829658a67df9d1306192.frag",
				],
				"size": 1440,
				"sha256":
					"b21ee747dfbad64e512bd4a7553be5240001cd2af1d91cba6e8fb7e4e4628359",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiPortraitEraser",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"6e7eea99a4966929666c6782bc95a6c3.frag",
				],
				"size": 2589,
				"sha256":
					"5698f586a4873fcd1ab92cfa0e3efa00a5e52002496d2e2db12d1f1e96ea10d0",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiPortraitEraser",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"8c37ef61af36dbbaf6af76e512707c88.frag",
				],
				"size": 2586,
				"sha256":
					"e0885b02c7baec0c0ed68d3ed936a3b50ca4ea12747c321be5ce7bb8db62f7cb",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiPortraitEraser",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"ae8785018fef61347fd1f13af7a770c8.frag",
				],
				"size": 1407,
				"sha256":
					"fa21bb88b4590b396bff8ee759db63b2511054a0ef552a854aaa21f0310f89bb",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiPortraitEraser",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"b116e41bfc689632eb85570089c0c058.frag",
				],
				"size": 1269,
				"sha256":
					"6f580f208d7461260dd24ea08a756b6815e272a5e67c118d779eafc637ecae9f",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiPortraitEraser",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"c81724c85f483a9d1fdd0aab035f2820.frag",
				],
				"size": 792,
				"sha256":
					"133809fbe433bac64ddf4a426efb30edc8db66084d28f0b9e756c56df5095ce4",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiPortraitEraser",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"d1a84bce644dba0ed54f0ea757bad6bb.frag",
				],
				"size": 4500,
				"sha256":
					"2297e90a746bee05f1277143a38e3394b4c838b786172e9ddb8ae5cd0b59e68e",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiPortraitEraser",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"f23e47a44a5b9377cc1cbcbef9b0307c.frag",
				],
				"size": 363,
				"sha256":
					"b50f4b2957c02f95930c0dd8dd2618df80fe276deeb0662b67ef3e8dbe881088",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiPortraitEraser",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"f4e71d0c955f5487218a865aea64e659.frag",
				],
				"size": 523,
				"sha256":
					"ffc9cf2deed48a21f93f71604a26b3464bbd0cc2993809ef43af152962b38cdf",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiWarp",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"f12d38bdfdd42243373bca2849a9445f.frag",
				],
				"size": 4786,
				"sha256":
					"e2a2846f8d7b505d50bc17913c8f77284f038acf4f0b479a2a7e6f1846192d6b",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiLayer",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"311011f458f3dd960d75dc31e1ae2f74.frag",
				],
				"size": 43233,
				"sha256":
					"046d08e29661630421ed8791452b73cec9460225ce784cf1e3ff462b6b39a9a1",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiAnimSeqLoadAndCrop",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"eade43c2f1bac03288c074b3071433fe.frag",
				],
				"size": 3669,
				"sha256":
					"cad2966ff735e42a7a8216d079ed833dd1f40764b1a19f39e2a711f038209109",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiCaustics",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"33eb63f168318ffb7a8cd0105f9561af.frag",
				],
				"size": 2977,
				"sha256":
					"5f27e9f921eb6a36dfde6376c27703f6855e175ff5857e3d56aa3dc4436e48b6",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiCaustics",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"9ee6e396b806595a46549fe1494d94af.frag",
				],
				"size": 1645,
				"sha256":
					"101ed2f0fc953fc4d4a9f25b56c8182cb42c6125e1d74a27338e2ef3aa6d174c",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiCaustics",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"d7dad26975d54c8b762b0b9c86538c81.frag",
				],
				"size": 3122,
				"sha256":
					"460c9caaa9c95c4b3422ece5cccd2fd53d88b0d14c53194a7d8122bda6ddbb05",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiCaustics",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"2a387582db6c6cd7dc5a5307d78876a2.frag",
				],
				"size": 4964,
				"sha256":
					"962176cf25e5cc69634122dcc5ff8f019e89b5e3f57577aa48b179165c262261",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiDeepGlow",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"13800300ce6536946b7fdd98853c3b1f.frag",
				],
				"size": 1888,
				"sha256":
					"ce49c6a4af4dbeaa757880fe8ba6cfb7c01ea0f635368a0d0eb86495d9986bd2",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiDeepGlow",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"d630b467c9c76a1fc777289222aff54c.frag",
				],
				"size": 171,
				"sha256":
					"1e8215c1e197daa5b1dfbee6c8c3a258a927a98a038a8fe47ed8d7a26b6ebbd7",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiDeepGlow",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"da15aed9393f7f1b6fb4709e5716d506.frag",
				],
				"size": 1997,
				"sha256":
					"0102bba6e521d23a43bfb2bd3bb5c974d01bf1e09fed5d0f880387ca4a136b50",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiDeepGlow",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"bcd274e176189c4bcab99dcb2698eabb.frag",
				],
				"size": 2609,
				"sha256":
					"67c0e539ed99090d9a1250b7a58fbf0c92b6da927ad5ad6f629a415d8e22cfdb",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiDeepGlow",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"7efa3cf07a534da7dd862d7c394d71af.frag",
				],
				"size": 3666,
				"sha256":
					"e6efe126d1e2da4ee02ca3da2aec2a7bd28aeebedc7f73ff2beb318cfb425d15",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiBCC_Prism",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"bafaa0ad87de182eb87df42c43abae73.frag",
				],
				"size": 4704,
				"sha256":
					"991776f82ed7b6938949145ed9303830aae2bdb974de7db14203fd9b0d806242",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiWarp",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"f12d38bdfdd42243373bca2849a9445f.vert",
				],
				"size": 18857,
				"sha256":
					"b50dbfdd693a099a22debae8eaf0262ba39b846cd3cd52a3a38d37b872e71a55",
			},
		],
		"streams": [
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/wave",
						"prefix": "11_",
						"digits": 5,
						"startIndex": 11,
						"frames": 40,
						"width": 512,
						"height": 512,
						"size": 2067760,
						"sha256":
							"888fd4c6cf53b9f0a722453e0825efd3d473bfb217006d82f7dcede725593b58",
					},
				],
			},
		],
		"mesh": {
			"segments": [
				"AmazingFeature",
				"effects",
				"LumiWarp",
				"mesh",
				"plane.mesh",
			],
			"size": 473308,
			"sha256":
				"2e33101df6ac0e4ce4b45cf35d5c33fb1807bcc4b70dd14b629efafe31a364b9",
		},
	},
] as const;
