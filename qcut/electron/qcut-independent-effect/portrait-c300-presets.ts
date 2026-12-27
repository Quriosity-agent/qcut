export const PORTRAIT_C300 = [
	{
		family: "portrait-effect",
		kind: "portrait-c300",
		effectId: "7399492386310688040",
		name: "C300",
		resourceId: "7226241938649780793",
		packageHash: "778ede7c2c58dbdc4fda2c424f89136c",
		category: "39264",
		vip: true,
		slider: "effects_adjust_filter",
		defaultValue: 0.8,
		secondarySlider: "effects_adjust_soft",
		secondaryDefault: 0.4,
		extraControls: [
			{
				key: "effects_adjust_noise",
				defaultValue: 0.2,
			},
			{
				key: "effects_adjust_sharpen",
				defaultValue: 0.3,
			},
			{
				key: "effects_adjust_blur",
				defaultValue: 0.55,
			},
		],
		streams: [
			{
				fps: 16,
				paletteAlpha: true,
				strips: [
					{
						directory: "AmazingFeature_noise/seq/huangbian",
						prefix: "huangbian_",
						frames: 10,
						startIndex: 1,
						digits: 1,
						size: 1232936,
						sha256:
							"42167f2023ce5d0e812c6133af2d7b648bba4b81442c9069148a5232d9abdc65",
						width: 500,
						height: 281,
					},
				],
			},
		],
		defaultDurationMs: 3000,
		requiresMatte: true,
		script: {
			segments: ["AmazingFeature_light", "lua", "SeekModeScript.lua"],
			size: 5993,
			sha256:
				"c9fa0005614d0e0b9d7a3b5cd30f60bdb5573fc57bc6c90a7c5edf114923ccd1",
		},
		shaders: [
			{
				segments: [
					"oilPaintingTexture",
					"Library",
					"ShaderData",
					"1d294cece9c192d838f4aff7451ee9ba",
					"shaderGLES",
					"e55ef22ef4f0fcb83026a91555ea21d5.frag",
				],
				size: 1574,
				sha256:
					"eb8e6424811896a1059e97cb4b5b05028daba129ad32600839f5fc50dcb9e9dc",
			},
			{
				segments: [
					"oilPaintingTexture",
					"Library",
					"ShaderData",
					"9edbf940ab076aa0619cfc1ab54e2cc7",
					"shaderGLES",
					"3e1a9767d4b11719824c211b471fbb6f.frag",
				],
				size: 11398,
				sha256:
					"86edb4d7b152504f5673e47758e4a334e0512d7a3324ec0f9917c0fcdf4cb67f",
			},
			{
				segments: [
					"AmazingFeature_light",
					"Library",
					"ShaderData",
					"658498625511b8a10b701b9530aedd39",
					"shaderGLES",
					"957f6f6ff7c189be573795d0434a4599.frag",
				],
				size: 1481,
				sha256:
					"c323464e9053d59e8e8b6acf83bf8649edeac48ebaa597ff8734269e91f54fb5",
			},
			{
				segments: [
					"AmazingFeature_light",
					"Library",
					"ShaderData",
					"1df44a4a8cd69702da2f1d12b1d31525",
					"shaderGLES",
					"7608bf5bfc79319e263067c4c176ee29.frag",
				],
				size: 741,
				sha256:
					"980d0eb45ee4987450c7763fd82e915f44e7d0f40f52a5651175d721d557f09c",
			},
			{
				segments: [
					"AmazingFeature_light",
					"Library",
					"ShaderData",
					"e11cd1f8a19bc0fe0b9bc473c2bc7573",
					"shaderGLES",
					"0a2dc16ea111ccc6abfa9539b91ea49a.frag",
				],
				size: 1127,
				sha256:
					"e3eb53011bd3b56c654c563a9b50562ca10073acde5111e0730c548400efd66c",
			},
			{
				segments: [
					"AmazingFeature_light",
					"Library",
					"ShaderData",
					"93ef9584b880cb8fd3fa33ae4c4bc552",
					"shaderGLES",
					"a5f478c6c6da707d7798a08b5378c733.frag",
				],
				size: 2169,
				sha256:
					"c8cce34564d9b9be5ffb4f9b5a1ba88b71353eb850f07298f6216cbf78ca39bd",
			},
			{
				segments: [
					"AmazingFeature_light",
					"Library",
					"ShaderData",
					"658498625511b8a10b701b9530aedd39",
					"shaderGLES",
					"957f6f6ff7c189be573795d0434a4599.vert",
				],
				size: 1236,
				sha256:
					"4a73c18dc80b5d666b90164e546e1c7102c9d84154452b1f9543203a1277d513",
			},
			{
				segments: [
					"AmazingFeature_light",
					"Library",
					"ShaderData",
					"1df44a4a8cd69702da2f1d12b1d31525",
					"shaderGLES",
					"7608bf5bfc79319e263067c4c176ee29.vert",
				],
				size: 1339,
				sha256:
					"8aad7bda17361d57ea1e74c52f5c112354c7dbf528483043cfc7c83ddb550311",
			},
			{
				segments: [
					"AmazingFeature_light",
					"Library",
					"ShaderData",
					"7d6dab684e0d103738f23280caf0c59e",
					"shaderGLES",
					"ad4a148620bce2fe6411d90f6afd4452.frag",
				],
				size: 936,
				sha256:
					"7d9ddc75b748a84df309d22814352a3e7f78aa51a092dd018fe71fbea2b189f5",
			},
			{
				segments: [
					"AmazingFeature_light",
					"Library",
					"ShaderData",
					"7d6dab684e0d103738f23280caf0c59e",
					"shaderGLES",
					"ad4a148620bce2fe6411d90f6afd4452.vert",
				],
				size: 1086,
				sha256:
					"109ea4a2b5c5b06531edb9c7bc93f1dc89dcbde8b4092eda800810c928e9bae1",
			},
			{
				segments: [
					"gaussBlur",
					"Library",
					"ShaderData",
					"3e08de96bb91159878da9c1ed4b45c13",
					"shaderGLES",
					"fdc78f905151bbff5f8e8bf0a1a961fc.frag",
				],
				size: 2065,
				sha256:
					"a5f388c92d2ea12f7e09ae4f306bb810763afe00807f46aef3210a5fc9a195e7",
			},
			{
				segments: [
					"gaussBlur",
					"Library",
					"ShaderData",
					"20d4ec9ea8970054797f5f2808522f9f",
					"shaderGLES",
					"42633ea36dba3e82fcc53eb7279ae032.frag",
				],
				size: 1833,
				sha256:
					"f2f81457f33758252da50ed139766c11200a7a8a985f344f598b94a09c8db35d",
			},
			{
				segments: [
					"strongSharp",
					"Library",
					"ShaderData",
					"acf21f47606b03bd21e0d628df3a838e",
					"shaderGLES",
					"e72da98c3aaa698802f34afac6919df1.frag",
				],
				size: 474,
				sha256:
					"f2792517233153221fb1f6630f723ae6ad705cffd7faa56f64a203fb3fac96f4",
			},
			{
				segments: [
					"strongSharp",
					"Library",
					"ShaderData",
					"7b5fc9656448b51461d059be1ac6631c",
					"shaderGLES",
					"bfbe596db4151a0cc0d781b9edf02633.frag",
				],
				size: 1605,
				sha256:
					"0774a45c1ce69275553401829443280a5cff66cb05810bde9351ef4bfb071125",
			},
			{
				segments: [
					"strongSharp",
					"Library",
					"ShaderData",
					"949db7d3e4c10332410cc42ff049f1d9",
					"shaderGLES",
					"3a9280c92ffc40c25cadb136d3746b70.frag",
				],
				size: 708,
				sha256:
					"48c0d9876df9053ce615c34bc89a0c727fde8ca167e2825d8cca0f6a857298bd",
			},
			{
				segments: [
					"AmazingFeature_noise",
					"Library",
					"ShaderData",
					"aca56f3e5f6ef73e595e4654ba7e1eda",
					"shaderGLES",
					"2161733dd77a99a20cf1e6b46e60c2a4.frag",
				],
				size: 6944,
				sha256:
					"c6e159daed4b486b84e4cbaf4c5ea5168a6d61ea2c7574c4f50fa9362bd75380",
			},
			{
				segments: [
					"AmazingFeature_noise",
					"Library",
					"ShaderData",
					"aca56f3e5f6ef73e595e4654ba7e1eda",
					"shaderGLES",
					"2161733dd77a99a20cf1e6b46e60c2a4.vert",
				],
				size: 895,
				sha256:
					"ea7c73afd297fb9776d743a376d9ff17fdc8473e4481f45f5ac5bb1c2367194e",
			},
		],
		images: [
			{
				segments: ["oilPaintingTexture", "image", "filter.png"],
				size: 190476,
				sha256:
					"a8393bf2d7705efee3fa3639cdd3ded91e73b41267f74d7aab08c55aaf0bc1d2",
				width: 512,
				height: 512,
			},
			{
				segments: ["oilPaintingTexture", "image", "skinFilter.png"],
				size: 184018,
				sha256:
					"562ac161363b5569c010c98713625e90bb90af4abea99aa42833865601a7de66",
				width: 512,
				height: 512,
			},
			{
				segments: ["oilPaintingTexture", "image", "clipname1_000.png"],
				size: 1588,
				sha256:
					"4cec9267adb107159504d82548ad0496bc2b8bcacb9778a0ada8cc5930bbb6a5",
				width: 3,
				height: 5,
			},
			{
				segments: ["AmazingFeature_light", "image", "sticker_009.png"],
				size: 5898,
				sha256:
					"a2757b4eac876378df21200bdd72443cd56d7f7b5a9f537b961d03bbf3478cae",
				width: 1,
				height: 1,
			},
		],
	},
] as const;
