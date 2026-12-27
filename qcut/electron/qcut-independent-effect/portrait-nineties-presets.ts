export const PORTRAIT_NINETIES = [
	{
		family: "portrait-effect",
		kind: "portrait-nineties",
		effectId: "7399492773583277346",
		name: "90s",
		resourceId: "7130675732702827045",
		packageHash: "d072b68ec8823db22e279f3919fe1827",
		category: "7731",
		vip: true,
		slider: "effects_adjust_sharpen",
		defaultValue: 0.2,
		secondarySlider: "effects_adjust_blur",
		secondaryDefault: 0.5,
		extraControls: [
			{
				key: "effects_adjust_horizontal_chromatic",
				defaultValue: 0.52,
			},
			{
				key: "effects_adjust_vertical_chromatic",
				defaultValue: 0.4,
			},
			{
				key: "effects_adjust_filter",
				defaultValue: 0.6,
			},
		],
		streams: [
			{
				fps: 30,
				paletteAlpha: true,
				strips: [
					{
						directory: "Noise/seq/noise",
						prefix: "noise",
						frames: 51,
						startIndex: 0,
						digits: 2,
						size: 201123,
						sha256:
							"56d642a071fd02959ffbeb50f015e57c2d5169af032bd7ee3422c5c983ea9370",
						width: 512,
						height: 288,
					},
				],
			},
		],
		defaultDurationMs: 3000,
		requiresMatte: true,
		script: {
			segments: ["Noise", "lua", "SeekModeScript.lua"],
			size: 892,
			sha256:
				"9ab95e73be6898ab0a7d0822acbe1cf42c191a61c203be8c21d6dd0f0a2abe6d",
		},
		shaders: [
			{
				segments: [
					"SkinSeg",
					"prefabs",
					"yicai_SkinFilter",
					"xshader",
					"skinseg.frag",
				],
				size: 1035,
				sha256:
					"4a9bdb6a2c73fdeaf0650ed5cea78700927bb2e07fdc08922fcca13bfd091c2c",
			},
			{
				segments: ["Blur", "xshader", "pass0.frag"],
				size: 1689,
				sha256:
					"4c716352c7f1f9f8261f9bca6bc248ab1306551134abdf493a73724198a33b23",
			},
			{
				segments: ["Blur", "xshader", "pass3.frag"],
				size: 2337,
				sha256:
					"d3d47b2b81a8f0db86b6ca5248ff5826c6086300b7d2313ca4e32ba5e8c3764c",
			},
			{
				segments: ["gaussBlur", "xshader", "pass0.frag"],
				size: 2065,
				sha256:
					"a5f388c92d2ea12f7e09ae4f306bb810763afe00807f46aef3210a5fc9a195e7",
			},
			{
				segments: ["gaussBlur", "xshader", "pass3.frag"],
				size: 1723,
				sha256:
					"1246893f30d08c3c7cccb084b8b05163e8812d39ecf9974471e99e8d076227e6",
			},
			{
				segments: ["ChromaticAberration", "xshader", "quad.frag"],
				size: 13176,
				sha256:
					"c8c736af82b33320c964f5324d4d5d6ed6e7e9654051340c1ca43ae9db8ae3f0",
			},
			{
				segments: ["strongSharp", "xshader", "pass0.frag"],
				size: 1671,
				sha256:
					"3e49605fd1f4768e6c047fbd7e36d3cf69408a633a145ca1ebd143e04d090122",
			},
			{
				segments: ["strongSharp", "xshader", "pass1.frag"],
				size: 1753,
				sha256:
					"6503e5240a911581ffb7ef3178cf2a49ad66a79466e65f594ad7017ed22f2c1e",
			},
			{
				segments: ["EdgeKira", "xshader", "quad.frag"],
				size: 5059,
				sha256:
					"0cae5f7083915cbef758ef091ae814c12cfc3d96bb8a2fb583a5318df92c7dff",
			},
			{
				segments: ["EdgeKira", "xshader", "output.frag"],
				size: 565,
				sha256:
					"ce649fbe344a5dec1f37d5103a236d1a8e47a3c143b34984fe847b0f14d5ceab",
			},
			{
				segments: ["Noise", "xshader", "quad.frag"],
				size: 1236,
				sha256:
					"844edbfaaa8ad7cd7d74592ecef074886f63057da6e628049fd10e3f6fee2dea",
			},
		],
		images: [
			{
				segments: [
					"SkinSeg",
					"prefabs",
					"yicai_SkinFilter",
					"image",
					"filter.png",
				],
				size: 287895,
				sha256:
					"d52b05320a3e7625c50bd8fd79107df8d318cc3d74cc3c690de153be6b71760b",
				width: 512,
				height: 512,
			},
			{
				segments: ["EdgeKira", "image", "kira_small.png"],
				size: 4775,
				sha256:
					"17116427056030e009366436703aad6a20347f2149caf6f41348133050812a2a",
				width: 148,
				height: 148,
			},
		],
	},
] as const;
