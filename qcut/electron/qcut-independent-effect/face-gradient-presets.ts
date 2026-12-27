export const FACE_GRADIENT_PROFILES = [
	{
		"family": "face-prop",
		"kind": "face-mask",
		"effectId": "7399492391838715176",
		"name": "迷幻模糊",
		"resourceId": "7182856220456260153",
		"packageHash": "b898048f4457baae9d3e2b37520db6cf",
		"category": "7728",
		"vip": true,
		"slider": "effects_adjust_intensity",
		"defaultValue": 0.7,
		"secondarySlider": "effects_adjust_blur",
		"secondaryDefault": 0.3,
		"extraControls": [
			{
				"key": "effects_adjust_luminance",
				"defaultValue": 0.3,
			},
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.33,
			},
			{
				"key": "effects_adjust_horizontal_shift",
				"defaultValue": 1,
			},
			{
				"key": "effects_adjust_vertical_shift",
				"defaultValue": 1,
			},
		],
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"layout": "gradient-blur",
		"mesh": {
			"segments": ["AmazingFeature", "mesh", "mask_faceuv22994_mesh.mesh"],
			"size": 45320,
			"sha256":
				"7c8eabf1d3e052bbbdfc6f74716f3f346330f358a93aa648047d4309e2735d62",
		},
		"scripts": [
			{
				"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
				"size": 6086,
				"sha256":
					"8daf6c59fdb85b03522797fc85dcf3de1fd6e80e8ed084ab2effb74e9204a107",
			},
			{
				"segments": ["AmazingFeature_glow", "lua", "SeekModeScript.lua"],
				"size": 11977,
				"sha256":
					"020056d47b74f3a9c2647718168641334b6645688dd1aa18f5696bb8506af5f2",
			},
		],
		"shaders": [
			{
				"segments": ["AmazingFeature", "xshader", "gles2_anlrol.frag"],
				"size": 636,
				"sha256":
					"0fde49553628dc76cc9b7f3378e78163c09aebe6d068d6a6f98aec1cdc14c8ec",
			},
			{
				"segments": ["AmazingFeature", "xshader", "quad.frag"],
				"size": 921,
				"sha256":
					"25364b920f55b12c6730425917f0e106a5ad72173b1d9d3949093a9122a8c494",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"GaussianBlur",
					"MatAndShader",
					"GaussianBlur.frag",
				],
				"size": 2749,
				"sha256":
					"7fb38aaef0b5a5308a1ad1007208add9a68957fb25d796d6cbd9986fc0752d1c",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"CCVectorBlur",
					"MatAndShader",
					"gradient",
					"gradient.frag",
				],
				"size": 3322,
				"sha256":
					"0f2735764a34dfc5342bbaaf0a8d22abc98581e43820c4eea6e907edf19c16bc",
			},
			{
				"segments": ["AmazingFeature_glow", "effects", "Grey", "Grey.frag"],
				"size": 433,
				"sha256":
					"7124a8a856657063e0c70ae4e26e784288c7b3a9dd73c1f068257e898b63469d",
			},
			{
				"segments": ["AmazingFeature_glow", "effects", "blur", "blur.frag"],
				"size": 1932,
				"sha256":
					"170fab5b480728b849bb492949db651f3c543e2da7b3a350f19bcdcfcc6b5e73",
			},
			{
				"segments": ["AmazingFeature_glow", "effects", "Glow", "Glow.frag"],
				"size": 538,
				"sha256":
					"ba669cbc8c0e0445b50214cf1afacb47b0294adc189f04d84ed5731437013432",
			},
		],
		"images": [
			{
				"segments": ["AmazingFeature", "image", "mask.png"],
				"size": 82909,
				"sha256":
					"18019b6db87e5218b40d3e5bd7c2577928c9df8808aff4923f0561b0bc6c4c0a",
				"width": 673,
				"height": 800,
			},
		],
		"streams": [],
	},
	{
		"family": "face-prop",
		"kind": "face-mask",
		"effectId": "7399491460120251700",
		"name": "爆闪锐化",
		"resourceId": "7222907722486780472",
		"packageHash": "35d1a64667f5699501310357ee8be9a1",
		"category": "5913750",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 1,
		"extraControls": [
			{
				"key": "effects_adjust_color",
				"defaultValue": 0,
			},
			{
				"key": "effects_adjust_luminance",
				"defaultValue": 1,
			},
			{
				"key": "effects_adjust_sharpen",
				"defaultValue": 0.7,
			},
		],
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"layout": "sharp-flash",
		"mesh": {
			"segments": ["Unsharp_Mask", "mesh", "mask_faceuv22994_mesh.mesh"],
			"size": 45481,
			"sha256":
				"9e40a9ef389c35bd88bb6c2f282a5fdcd2517146f9941c42f054d892b43a0f32",
		},
		"scripts": [
			{
				"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
				"size": 17968,
				"sha256":
					"e27b91b54a7144e7c71eba05aac1a947868913a78224b6ee0e3abde7dd72d62c",
			},
			{
				"segments": ["AmazingFeature2", "lua", "SeekModeScript.lua"],
				"size": 6210,
				"sha256":
					"36c4d13f3b1ab92573781cb15deb48f62efb0e57eceead89487c020cfb3cd534",
			},
		],
		"shaders": [
			{
				"segments": [
					"Unsharp_Mask",
					"Library",
					"ShaderData",
					"c888b2d349db7f481e042dfbb0cdfd64",
					"shaderGLES",
					"e86f8cf2624461a667ca90a3274a5e50.frag",
				],
				"size": 632,
				"sha256":
					"72b32417731e94833195b7e3cfdbf174018307678bd37cd174247a27f6d33a4b",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"d885d45ab5db7f4390e380b56d074d8f",
					"shaderGLES",
					"251ee26238a4e4a5b8b16abba12ad78d.frag",
				],
				"size": 532,
				"sha256":
					"62f347745922a756de061a070b988d66db18c903fd4bc168b88d62b71802c383",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"76094baeefa09d21b383b14d20d3233b",
					"shaderGLES",
					"11eb02e90ee594295a256d5d3ea991ed.frag",
				],
				"size": 1143,
				"sha256":
					"4f34b0990b5bbe40e510df8b4c9b59cf2031989861839310613636f25ff13163",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"c8bdf3cac2154dbc48a419a37719fd37",
					"shaderGLES",
					"9072d823b422c937b750a849d3b23074.frag",
				],
				"size": 1145,
				"sha256":
					"2572a452e8e93c888cca6c699e3b9ba457a53317cf70b9a9fa081f16ac72682c",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"7402c74042060fb9c52ddc60c8c45c46",
					"shaderGLES",
					"2f4fe18337965f1ec2af4b72e4e29b2b.frag",
				],
				"size": 1935,
				"sha256":
					"5286dcc56cce877dc09dbe7226160129108db23407c0f10d01557c85d0509f45",
			},
			{
				"segments": [
					"Unsharp_Mask",
					"Library",
					"ShaderData",
					"9f00c667269e95cac6c1e311b07daddd",
					"shaderGLES",
					"a8620335d753d41c7ee06a6e4fa3a7c3.frag",
				],
				"size": 1793,
				"sha256":
					"a51438f04523a07c1d4aec9352156831df4d1b4257bde60498368f0fd2494e5c",
			},
			{
				"segments": [
					"Unsharp_Mask",
					"Library",
					"ShaderData",
					"4774cde3b5aec86db080d210acf2507e",
					"shaderGLES",
					"03dfc1a761e8ef608d030b2a38de6f8e.frag",
				],
				"size": 1646,
				"sha256":
					"46daef329318641e6f82c7d1713442b4278dfb7309af1ba43ba0d8f3c14a9ea4",
			},
			{
				"segments": [
					"Unsharp_Mask",
					"Library",
					"ShaderData",
					"8028e1933cda61392e8f1de94a1abdd1",
					"shaderGLES",
					"4ee5ad8934945bb348462a41bab15249.frag",
				],
				"size": 1980,
				"sha256":
					"b1955ab7a78da58f2ccc0f047fd286ffbf3dcbc8b29f2c00a7b2ea7fcd224801",
			},
			{
				"segments": [
					"S_Glow",
					"Library",
					"ShaderData",
					"eca3f9518967a7b4ac37632e36d719e5",
					"shaderGLES",
					"224795f1941a68e89f8e7ebd502072ce.frag",
				],
				"size": 1144,
				"sha256":
					"2f2980455e5c4f03fbaf25307d5fa35be10c2f98e13bb3b0caae9a262e1827bd",
			},
			{
				"segments": [
					"S_Glow",
					"Library",
					"ShaderData",
					"8915207e184521d80a8267131d829ab7",
					"shaderGLES",
					"72ed4de76bde8bd914acd66625e85893.frag",
				],
				"size": 2470,
				"sha256":
					"57c0d6a09d8bd5b6d542b8553770ffad722a5b7fe23a1dea384fa31e457b72fb",
			},
			{
				"segments": [
					"S_Glow",
					"Library",
					"ShaderData",
					"df3d863b163d58694a9cbe0686020a98",
					"shaderGLES",
					"c61f0463293358b2ea92d0dc7d06e8a1.frag",
				],
				"size": 2449,
				"sha256":
					"ca83241b80626d83f5f039e03a09e0dafd7e41dd7cbc1445c9258ea53fec55f8",
			},
			{
				"segments": [
					"S_Glow",
					"Library",
					"ShaderData",
					"d599178e58a93fb05587cef0c03b447f",
					"shaderGLES",
					"f11470bf737b5db9aaff4a8921a81120.frag",
				],
				"size": 2470,
				"sha256":
					"d3147382b69fcdcbe02b165b2e42988a37bc2793df82cfd26e1c015b1fb64cc8",
			},
			{
				"segments": [
					"S_Glow",
					"Library",
					"ShaderData",
					"60a95827e9ddb3e1d04b228ea4ac961f",
					"shaderGLES",
					"abf1e64cd344b47a1ec4ec133f85ba47.frag",
				],
				"size": 2449,
				"sha256":
					"897e98b5d4709400a8fcdbc9178947d961fb57b3de69913d6b9f55fc33134fa3",
			},
			{
				"segments": [
					"S_Glow",
					"Library",
					"ShaderData",
					"50a226faeb0c56cc65c705d4ce921239",
					"shaderGLES",
					"0d93b0cb1f3cfa5e24b4788bcb77b88c.frag",
				],
				"size": 2996,
				"sha256":
					"ba7b02d09ba7a4545fa49c5e65127a528d6561d9dea2b59e36066be749d347f6",
			},
			{
				"segments": [
					"AmazingFeature2",
					"Library",
					"ShaderData",
					"4fbcbb2d72e1bbc8d965bda9f2de298d",
					"shaderGLES",
					"0cdfe8398975db9a4d893c8c94935021.frag",
				],
				"size": 1193,
				"sha256":
					"c84a92d72b57fa9fe431c13f5c28ea67ca1e25348f408211a990746acc77e4b9",
			},
			{
				"segments": [
					"AmazingFeature2",
					"Library",
					"ShaderData",
					"f047f99bcd573ea037c9eb6e7b2957bf",
					"shaderGLES",
					"0a309f28cd566b1fc5fe60e95a091c87.frag",
				],
				"size": 2307,
				"sha256":
					"856913d0332bf508e8c49febd68293856815beeba74abe2635a57de5ab16ecbb",
			},
		],
		"images": [
			{
				"segments": ["Unsharp_Mask", "image", "mask.png"],
				"size": 32375,
				"sha256":
					"017501c724cb80acacefd9a71d91135659cb1080b0de1e2cd2b5225c3c801b5e",
				"width": 500,
				"height": 500,
			},
			{
				"segments": ["AmazingFeature", "image", "dark.png"],
				"size": 46327,
				"sha256":
					"aeeac3482cc68a8e15e88f0d94037fff5a417b57b50f8a82f404edb003fc57bc",
				"width": 720,
				"height": 1280,
			},
			{
				"segments": ["S_Glow", "image", "colLine.png"],
				"size": 1279,
				"sha256":
					"4d706ee35b99ebb403d5fe65c5ee36d5c1f9069e792af81a7ec56c7d56f4cde8",
				"width": 750,
				"height": 3,
			},
			{
				"segments": ["AmazingFeature2", "image", "filter.png"],
				"size": 91454,
				"sha256":
					"c54c22b9d45efca4f7b3656f57de249a855087eb05415bc0bd2ea244e52d29ca",
				"width": 512,
				"height": 512,
			},
		],
		"streams": [],
	},
] as const;
