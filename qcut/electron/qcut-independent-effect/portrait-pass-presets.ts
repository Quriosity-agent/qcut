export const PORTRAIT_PASSES = [
	{
		"family": "portrait-effect",
		"kind": "portrait-pass",
		"effectId": "7399498969744723200",
		"name": "沉沦",
		"resourceId": "7000286535568331294",
		"packageHash": "d51ccd617949084e33fefe3020dc6c59",
		"category": "34207",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_range",
		"defaultValue": 1,
		"secondarySlider": "effects_adjust_color",
		"secondaryDefault": 1,
		"extraControls": [
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.33,
			},
		],
		"layout": "sink",
		"short": 360,
		"script": {
			"segments": ["cleanAvatar3D", "lua", "anim", "SeekModeScript.lua"],
			"size": 2240,
			"sha256":
				"ab0160bbc9a7d0e77cff2630e073fb1e96e40c8b301c851135e9ef6439940bfa",
		},
		"shaders": [
			{
				"segments": [
					"cleanAvatar3D",
					"Library",
					"ShaderData",
					"d8d884810d7d603c69521b2a3c9b55f2",
					"shaderGLES",
					"b4a3c08ebb1f2161132042f8efc22b7a.frag",
				],
				"size": 2285,
				"sha256":
					"ffa8b8970f3e19fb09f5728cf56177f6538cc54da173192f00165dd778ee3ea3",
			},
			{
				"segments": [
					"cleanAvatar3D",
					"Library",
					"ShaderData",
					"c999ce0aa60bd3a734fd142ef9cd5836",
					"shaderGLES",
					"8c343805d5e538534cd867674b976f22.frag",
				],
				"size": 725,
				"sha256":
					"f7ad402f1801d1d2f75e7a9e6e5770fe89c74bf8fef4a94b8290e7cbfd1d8d40",
			},
			{
				"segments": [
					"cleanAvatar3D",
					"Library",
					"ShaderData",
					"89a65c9b51e48a333356c3a680552d10",
					"shaderGLES",
					"3314bd47089c0307269ecacef3923f27.frag",
				],
				"size": 658,
				"sha256":
					"020127ebf47196139fa5f209ca724dae28e8b1976337e55effe501534d7189be",
			},
			{
				"segments": [
					"cleanAvatar3D",
					"Library",
					"ShaderData",
					"0a0486d7d71db06532d81c3b1a8e1ef1",
					"shaderGLES",
					"dc79e0b75556b0361248895e5eef4f28.frag",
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
					"06972cdad7570adf09db628521411aeb",
					"shaderGLES",
					"6d574c75875f49bc44bf04c502999906.frag",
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
					"018300562949c21f69dbfc9b725739a4",
					"shaderGLES",
					"0ef71a3cd2a0e2e6e29de27e98c80acd.frag",
				],
				"size": 245,
				"sha256":
					"455f68cf44860f3634f4426e480a0e90d81dcfb5b836de8c227bbf5fa5755075",
			},
		],
		"controller": {
			"segments": [
				"cleanAvatar3D",
				"pass",
				"mattingSingleLine",
				"lua",
				"MaskLine.lua",
			],
			"size": 5394,
			"sha256":
				"15dd57a2592b76f26c957e0a8882e1ddbfb7a13f1645f3524750f3989684e9b7",
		},
		"images": [
			{
				"segments": [
					"cleanAvatar3D",
					"pass",
					"mattingSingleLine",
					"image",
					"color.png",
				],
				"size": 316,
				"sha256":
					"515303b39ca649ce0b36f0250e89d792c078735572207328b12bca96b72030bb",
				"width": 1,
				"height": 256,
			},
		],
	},
	{
		"family": "portrait-effect",
		"kind": "portrait-pass",
		"effectId": "7399493685236305152",
		"name": "动感光束",
		"resourceId": "7162091309375689223",
		"packageHash": "c207ee22fb2056b01b4b235a706dabed",
		"category": "5913750",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_intensity",
		"defaultValue": 0.5806000232696533,
		"secondarySlider": "effects_adjust_range",
		"secondaryDefault": 1,
		"extraControls": [
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.8,
			},
			{
				"key": "effects_adjust_horizontal_shift",
				"defaultValue": 0.3977999985218048,
			},
		],
		"layout": "beam",
		"short": 128,
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 4780,
			"sha256":
				"99da1b6ffc63323a16a24f72e215d2f83881af84de7de6ad83eb1b158fc50182",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"e8d2421c9d811f0b7d3085606386a5fb",
					"shaderGLES",
					"25f7ddc3a2bf6878404a09a723fbcd3d.frag",
				],
				"size": 3943,
				"sha256":
					"7d025e52fd0b01e3dfb94351e4afe5e36495a401bb9d435ed196d04e1274d9ff",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"cb796b03eeb8cd172f806bef908743bd",
					"shaderGLES",
					"046a2efff4bc3c74331ac568bd9915e4.frag",
				],
				"size": 2795,
				"sha256":
					"48ad85a753802cafba48aa6d6c08c1a644e911b60540897783d317903f1f0c29",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"688e6b8b33f10edcb7f344b4dcac9ba8",
					"shaderGLES",
					"e9cef0f4e0b36063408d31cd232aa210.frag",
				],
				"size": 1451,
				"sha256":
					"ac7693eae45cf54736afe22dd573f75f90dd070aced0018d538923d116e173dc",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"6492c62def69eca45baecb5fbd9d7183",
					"shaderGLES",
					"657744c490247caaf83d6239a8977ea5.frag",
				],
				"size": 2706,
				"sha256":
					"cf5c3249e3a05130f03c4ea09ce421d7d23d67b5c662fffb9a8d661d1a39e57d",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"5f6137a9655cc2f68eb01188f9dc2ecd",
					"shaderGLES",
					"c436b2ac22340a0b074a1ba2bb467780.frag",
				],
				"size": 2007,
				"sha256":
					"5dbe19b4edd241fba05b28f4579ce2d4bda1656ac14f5cd8f235585708878ede",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"088921830833bc48026b7fca64e40f79",
					"shaderGLES",
					"dc7a2c6e91bf0af1e0ee27f663fcac4a.frag",
				],
				"size": 3943,
				"sha256":
					"7d025e52fd0b01e3dfb94351e4afe5e36495a401bb9d435ed196d04e1274d9ff",
			},
		],
		"controller": {
			"segments": [
				"AmazingFeature",
				"effects",
				"HighlightNew",
				"lua",
				"EventScript.lua",
			],
			"size": 2258,
			"sha256":
				"38fc4ed7f8be3550a7705e78322dbe2f009e7b974d3e9cb389f884f7c9ca0ea0",
		},
	},
	{
		"family": "portrait-effect",
		"kind": "portrait-pass",
		"effectId": "7399497713269624099",
		"name": "拼贴抽帧",
		"resourceId": "7142777693707178533",
		"packageHash": "5f7e004aec43da49f70d345717f275cf",
		"category": "34207",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_vertical_chromatic",
		"defaultValue": 0,
		"secondarySlider": "effects_adjust_horizontal_chromatic",
		"secondaryDefault": 0.1,
		"extraControls": [
			{
				"key": "effects_adjust_size",
				"defaultValue": 0.3,
			},
			{
				"key": "effects_adjust_texture",
				"defaultValue": 0.6612999439239502,
			},
			{
				"key": "effects_adjust_filter",
				"defaultValue": 0.65,
			},
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.33,
			},
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 1,
			},
		],
		"layout": "paper",
		"short": 360,
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 2513,
			"sha256":
				"bb4f44ce6616a9630e8cd9dde680343011a959300634babdc2be4d69c8783f50",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"bb076fe87bc8d2d379afe41290a648c8",
					"shaderGLES",
					"6d6bc890dc8e862184bbb6d6a30ec824.frag",
				],
				"size": 772,
				"sha256":
					"229e53791b71320ab3ec20db6afd0b1c397a58d9e503c43fc5d05be7912cd7e4",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"af76fe721ab28c932ca59f175a11d7a7",
					"shaderGLES",
					"bb93c5e3b574b495f180c504818f9084.frag",
				],
				"size": 275,
				"sha256":
					"11e79b4d1a8617701f6528361413cbbd30f4d1e7d694f5f52d4e90eb366c064b",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"8cb2f3cd91b2baeb085e4c3a3b825c4b",
					"shaderGLES",
					"9e60176fb1703737b6ca79a8be59077b.frag",
				],
				"size": 946,
				"sha256":
					"91e1c6352f593afabedc3bfd99e3692884f1ce4facece1a76f06b50373733814",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"64c5f415ba131ce00ced0385c36052c2",
					"shaderGLES",
					"ee365441c832dccb631c9870740bef45.frag",
				],
				"size": 5013,
				"sha256":
					"0cf9a722d9b68869eda9c10850274d37679e1f88eb10f3114b12da1035eba547",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"3f969ad2c6b2cbf039654bd2437e80af",
					"shaderGLES",
					"6552e7b48076be265e4df4fc3ee630bb.frag",
				],
				"size": 212,
				"sha256":
					"c5351edb5d61ea62fe1dd4fff3259f3f5b64d1da03985b19761df579ddb69332",
			},
		],
		"images": [
			{
				"segments": ["AmazingFeature", "image", "filter_bg.png"],
				"size": 333001,
				"sha256":
					"b7e7b850d64ab5fc5e5d18b3380b1bfbd32cbec7753e0cae5de2397daf26ccd3",
				"width": 512,
				"height": 512,
			},
			{
				"segments": ["AmazingFeature", "image", "bg.png"],
				"size": 268350,
				"sha256":
					"20be72f126d2bd9513f1e0aa30d1785d9bbd92d94d13e5de5d25439f4651e8af",
				"width": 1000,
				"height": 1000,
			},
			{
				"segments": ["AmazingFeature", "image", "bgCol.png"],
				"size": 2097,
				"sha256":
					"0233f659481f633614b58d880ecf80753b76e63b8df58f12a38344d2d855a269",
				"width": 180,
				"height": 1,
			},
			{
				"segments": ["AmazingFeature", "image", "edge.png"],
				"size": 242965,
				"sha256":
					"fd782198aeadf41139302ec7f2b7e203a9ac6c1f6a7a49d396f577ca4a94835f",
				"width": 1000,
				"height": 1000,
			},
			{
				"segments": ["AmazingFeature", "image", "line.png"],
				"size": 2081,
				"sha256":
					"321e5cfe0a9d03b72c2a14e7e41bbe909ddccd7dcf285596bcf584829638bd81",
				"width": 180,
				"height": 1,
			},
			{
				"segments": ["AmazingFeature", "image", "1.png"],
				"size": 946564,
				"sha256":
					"a2df6e35eacb05727ad3e5e05434254e2fc6a67f1154728026e066e1f875533b",
				"width": 1000,
				"height": 1000,
			},
		],
	},
] as const;
