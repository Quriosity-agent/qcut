export const PORTRAIT_BOKEH = [
	{
		family: "portrait-effect",
		kind: "portrait-bokeh",
		effectId: "7399497489281240320",
		name: "失焦光斑",
		resourceId: "7280121081208246845",
		packageHash: "ee8ad3ff7cb63cf14e6776b81dd80462",
		category: "7728",
		vip: true,
		slider: "effects_adjust_size",
		defaultValue: 0.12,
		secondarySlider: "effects_adjust_number",
		secondaryDefault: 0.85,
		extraControls: [
			{
				key: "effects_adjust_filter",
				defaultValue: 0.3,
			},
			{
				key: "effects_adjust_speed",
				defaultValue: 0.34,
			},
		],
		streams: [
			{
				fps: 1,
				strips: [
					{
						directory: "seq/seq/seq_2",
						prefix: "seq",
						frames: 116,
						startIndex: 1,
						digits: 5,
						size: 623252,
						sha256:
							"fc2133690c91841ed86422b8d7fc8fdbaf86f6abf3811f55d6c99c2cf55a2a23",
						width: 400,
						height: 711,
					},
				],
			},
		],
		defaultDurationMs: 3000,
		requiresMatte: true,
		script: {
			segments: ["blur", "lua", "AEData.lua"],
			size: 5135,
			sha256:
				"551bcd1c1bae29a1232e294ee0f5c773f5c80e1cdb62575279fba1fd36a2c6ba",
		},
		shaders: [
			{
				segments: [
					"kira",
					"Library",
					"ShaderData",
					"a63b562bbc0570d47bdac10a01f2273f",
					"shaderGLES",
					"20ddc2dd99b4da9b55a59b3d248b9386.frag",
				],
				size: 2799,
				sha256:
					"bea96c964c4f899f5c8846d695856b1efbc49dcd8e324c33256abdb79d1a3b47",
			},
			{
				segments: [
					"seq",
					"Library",
					"ShaderData",
					"84b39bc68052558252aa1ec940c79681",
					"shaderGLES",
					"19ed6b3f670e951068a9178b5f390d3a.frag",
				],
				size: 1287,
				sha256:
					"c219ade6868e2585f69c65054ccba3dddcb4bea1aab7800973c69f2c98fe7183",
			},
			{
				segments: [
					"blur",
					"Library",
					"ShaderData",
					"48e7c1e0b38562ab635ea1496a20fa55",
					"shaderGLES",
					"f296f9ae192dca6ae1f7c416265ee244.frag",
				],
				size: 1646,
				sha256:
					"e3db74e353543a95d72ae38282afe8a80fc21ab57a2751f789d86e29e4234bd8",
			},
			{
				segments: [
					"blur",
					"Library",
					"ShaderData",
					"5a27150944e6a3c602c820b68b1db8a3",
					"shaderGLES",
					"188e4595204ae3400b857ad137c4c55b.frag",
				],
				size: 2163,
				sha256:
					"f618bbd1873f373c1b947d5fc5556c4d8b3a0b5b9461d7007dde8bd7861017ad",
			},
			{
				segments: [
					"paopao",
					"Library",
					"ShaderData",
					"2f1195f1bf70b350655fffd155021850",
					"shaderGLES",
					"0be7676b977102e09b64facad8dbfcfc.frag",
				],
				size: 2065,
				sha256:
					"a5f388c92d2ea12f7e09ae4f306bb810763afe00807f46aef3210a5fc9a195e7",
			},
			{
				segments: [
					"paopao",
					"Library",
					"ShaderData",
					"1d25584a1e27cb6c8da1a77d426732d6",
					"shaderGLES",
					"0f7bded2ed9f122efd2c73a1e5ca78f6.frag",
				],
				size: 1954,
				sha256:
					"c33f1b1aca63439c25d80fbb7232500990473841528201db6d1e20133686aeee",
			},
			{
				segments: [
					"paopao",
					"Library",
					"ShaderData",
					"95be8b0f4de886717dd508fe7b4c9dec",
					"shaderGLES",
					"9dcbd939adf1c5ec6b3834c412a323f3.frag",
				],
				size: 1453,
				sha256:
					"aef3c6a194eeb3dad086d346d6ec7db132d457271fbbf9264ef3638a79b054d6",
			},
			{
				segments: [
					"paopao",
					"Library",
					"ShaderData",
					"95be8b0f4de886717dd508fe7b4c9dec",
					"shaderGLES",
					"9dcbd939adf1c5ec6b3834c412a323f3.vert",
				],
				size: 366,
				sha256:
					"fad70da349a5479a65e63e39b813ffb87840ee2c65a7bd774c32d9db53f39f83",
			},
		],
		images: [
			{
				segments: ["kira", "image", "mask3.png"],
				size: 43701,
				sha256:
					"355a3f895f1809ff660d4dadf538480ea92721b074496bd45107987621ae6167",
				width: 500,
				height: 500,
			},
			{
				segments: ["kira", "image", "texture.png"],
				size: 330215,
				sha256:
					"6081fd2af8b87913375203d9fec380ae44b4b4ea42c91c8f0bd7f7632bde5270",
				width: 525,
				height: 1024,
			},
			{
				segments: ["blur", "images", "filter_bg.png"],
				size: 228968,
				sha256:
					"a47a44e12ddb45faa262f6b21abd06a32679d7ede018e5ed8a9ea4a1c45bee77",
				width: 512,
				height: 512,
			},
			{
				segments: ["blur", "images", "filter.png"],
				size: 179429,
				sha256:
					"4458ecbc7de696106722faaa2195dcc8678b6c8e9927a129c9055879d10a90f8",
				width: 512,
				height: 512,
			},
		],
	},
] as const;
