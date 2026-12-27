export const PORTRAIT_CLARITY = [
	{
		family: "portrait-effect",
		kind: "portrait-clarity",
		effectId: "7399496594908826920",
		name: "画质清晰",
		resourceId: "7348707427165934107",
		packageHash: "cc559eaa8a6b92f5aa5569fa4a8e2342",
		category: "7728",
		vip: true,
		slider: "effects_adjust_luminance",
		defaultValue: 0.25,
		secondarySlider: "effects_adjust_filter",
		secondaryDefault: 0.7,
		extraControls: [
			{
				key: "effects_adjust_sharpen",
				defaultValue: 0.8,
			},
			{
				key: "effects_adjust_blur",
				defaultValue: 0.3,
			},
			{
				key: "effects_adjust_range",
				defaultValue: 0.7,
			},
			{
				key: "effects_adjust_size",
				defaultValue: 0.5,
			},
			{
				key: "effects_adjust_soft",
				defaultValue: 0.33333333333333,
			},
		],
		defaultDurationMs: 3000,
		requiresMatte: true,
		script: {
			segments: ["AmazingFeature", "lua", "LumiFamily", "LumiExportData.lua"],
			size: 3207,
			sha256:
				"b91749d6f6f2d95faebfd721ea606e0afae72b0e955cd252c30cf0445fc5b05a",
		},
		shaders: [
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"e9fa150804069c086e3745ce50ad8a41",
					"shaderGLES",
					"9551ba8880601cda681997125bfe3377.frag",
				],
				size: 1109,
				sha256:
					"943414b07bc75ad28e2ab46216b0213f2a4f16ad4830c2defc17654a817c517b",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"39ad313128351058f3c145c030921b74",
					"shaderGLES",
					"15f17c779dc0c7413040693cf12edaaf.frag",
				],
				size: 1840,
				sha256:
					"eb279328c7d26cb97232ca690602b2387d6137a870e99a81d96c10943d5b8537",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"6cd10f0e055b3e1cd09a48466afe14d1",
					"shaderGLES",
					"97a251904f03a33059230deb75e52edf.frag",
				],
				size: 2614,
				sha256:
					"ab9eab6272a62e6a1cf3887835c60d8949899780b8303dfbe0466a14beb2239b",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"47d93ff3e60c81fccb25b2237f50b231",
					"shaderGLES",
					"782023e556b1862cf9b91b2e3be40e23.frag",
				],
				size: 1713,
				sha256:
					"630831e8602a1b31a07b12e47679a0e413b64d17437198613e7ff8a7c19b7f40",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"625a91e9f99d9a933672b721e65e8a0f",
					"shaderGLES",
					"15f04ce688bbe7bc1dfde7f285f09792.frag",
				],
				size: 1762,
				sha256:
					"26c47f6b1a356e28852bd18d3a126f32ae75bb5e05c8a679e8b1bd2de91f2dc6",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"9140324d3fb71d2144d49989f92b8537",
					"shaderGLES",
					"b48cb9135d927ada37ea8eb49380e207.frag",
				],
				size: 1762,
				sha256:
					"764b84003987e6eb80dd16d63b705111add2e0c3c79c5e1e542ac799b340ef3d",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"b9433c861cc7be7fe6de1de42acedd9d",
					"shaderGLES",
					"66fc60e5ffc558f5698508756f4b36ba.frag",
				],
				size: 2839,
				sha256:
					"5c9ebb0c82bd32bc1bee284127d07f99b7f07362a88b54358c4f6798aaf45be0",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"4a2c6f854f293479728c860763486837",
					"shaderGLES",
					"664e934d449d039835899a3795409312.frag",
				],
				size: 3300,
				sha256:
					"d71942fa65536acc465791b0bc4cac1739195b63ba6b276dc70b9d85a7457d31",
			},
			{
				segments: [
					"SkinFilter",
					"Library",
					"ShaderData",
					"88507e240b2c1bab28e75d39684a17d8",
					"shaderGLES",
					"6c36532b3009150bab8f109108c21e68.frag",
				],
				size: 1113,
				sha256:
					"0e773d46ca0b90446b942a32d0d48a874ed220952903f553c100b845877c9ff5",
			},
		],
		images: [
			{
				segments: ["AmazingFeature", "resource", "images", "color2.png"],
				size: 60068,
				sha256:
					"90b55e8c4fc14d452f8d2e2d04c8572bc356401aa4f8e5cffad86abfeea18da8",
				width: 512,
				height: 512,
			},
			{
				segments: ["AmazingFeature", "resource", "images", "filter_skin.png"],
				size: 3567,
				sha256:
					"c6602ca70a79e63ce96a149f8e871995fb643fe9f57fa14b4f175821313815df",
				width: 512,
				height: 512,
			},
			{
				segments: ["SkinFilter", "image", "filter_bg.png"],
				size: 173707,
				sha256:
					"7899651112ba686efc780e787e342225f7444ac93864249fce37ab8147433263",
				width: 512,
				height: 512,
			},
			{
				segments: ["SkinFilter", "image", "filter_skin.png"],
				size: 244052,
				sha256:
					"c9cd7e696a7138fd93fd4b1a9f75bcfee65e898f7061cdf5691ca9b88fcf4ae1",
				width: 512,
				height: 512,
			},
		],
	},
] as const;
