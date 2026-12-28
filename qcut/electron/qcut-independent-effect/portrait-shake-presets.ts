export const PORTRAIT_SHAKE = [
	{
		family: "portrait-effect",
		kind: "portrait-shake",
		effectId: "7399493028517399843",
		name: "震动推镜",
		resourceId: "7345004981029704233",
		packageHash: "5bf27d35a96a9cadae471881ad7fcff9",
		category: "7728",
		vip: true,
		slider: "effects_adjust_intensity",
		defaultValue: 0.5,
		secondarySlider: "effects_adjust_speed",
		secondaryDefault: 0.3333333333,
		extraControls: [
			{
				key: "effects_adjust_size",
				defaultValue: 0.22,
			},
		],
		defaultDurationMs: 3000,
		requiresMatte: false,
		script: {
			size: 13904,
			sha256:
				"9afdebe67ad15ee57065c000903daa3f8344dec60091dffc832b0585561bda27",
			segments: ["AmazingFeature", "lua", "src", "AE.lua"],
		},
		shaders: [
			{
				size: 268,
				sha256:
					"1a8735672a587e24a6f0b09f9a566b54efb515e817c246e74aa136c80781a9cd",
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"cdfe100c0bea82829e8e04f49c047231",
					"shaderGLES",
					"b82d130ad5f86d565112a35ebc32e00b.frag",
				],
			},
			{
				size: 222,
				sha256:
					"94c73b1b7791853f78c1d2f21d544bf885e74f48522cf993badfecada12c6e13",
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"cdfe100c0bea82829e8e04f49c047231",
					"shaderGLES",
					"b82d130ad5f86d565112a35ebc32e00b.vert",
				],
			},
			{
				size: 2092,
				sha256:
					"5eab94039ed9ebc1e57bf7f93ec3a2003c598579a4c88bbf72f58825d903f36a",
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"204889ca392dedc49286d7964f95f491",
					"shaderGLES",
					"cfa533d02238781c9143f503c418880f.frag",
				],
			},
			{
				size: 1133,
				sha256:
					"cea67f4c84c894fcc4367d776af7886082d69c0549b4b315701dc34b044cf684",
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"855b7efffa87ce17542ea88034050391",
					"shaderGLES",
					"6915437f0881c10bdc1d99697a8abda7.frag",
				],
			},
			{
				size: 141,
				sha256:
					"1cb75ab4d92fa2f149aff84fe6974aed5cf03e5d02e1718ca6232a5e392fac0f",
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"95d222cbe91f5a8551c4f9de67b83a64",
					"shaderGLES",
					"cd4d8650ad675ffa315390ea6b8ae3ff.frag",
				],
			},
			{
				size: 221,
				sha256:
					"22ee672743564e7e6af84e7fcbed879c528880916bbc401105f0dc1495f3ee63",
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"95d222cbe91f5a8551c4f9de67b83a64",
					"shaderGLES",
					"cd4d8650ad675ffa315390ea6b8ae3ff.vert",
				],
			},
		],
	},
] as const;
