export const PORTRAIT_BETAMAX = [
	{
		family: "portrait-effect",
		kind: "portrait-betamax",
		effectId: "7399491603724848424",
		name: "betamax",
		resourceId: "7239937281937642041",
		packageHash: "d90a50816076c6e38d2cdb8bf82b1cbe",
		category: "39264",
		vip: false,
		slider: "effects_adjust_filter",
		defaultValue: 0.7,
		secondarySlider: "effects_adjust_blur",
		secondaryDefault: 0.65,
		extraControls: [
			{
				key: "effects_adjust_sharpen",
				defaultValue: 0.25,
			},
			{
				key: "effects_adjust_distortion",
				defaultValue: 0.4,
			},
			{
				key: "effects_adjust_texture",
				defaultValue: 0.55,
			},
			{
				key: "effects_adjust_size",
				defaultValue: 0.6,
			},
		],
		defaultDurationMs: 3000,
		requiresMatte: true,
		script: {
			segments: ["AmazingFeature", "lua", "SeekModeScript.lua"],
			size: 4288,
			sha256:
				"9a8d3bfeac471ee322c2496ebeb2bee899a02c331f06d968d496a0896cc0e610",
		},
		shaders: [
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"2213e2a88cac9e15697c7baa1c916970",
					"shaderGLES",
					"1eb9b1806001a53d9d4c3bb17ed328ec.frag",
				],
				size: 1411,
				sha256:
					"d6d3c9dbe0f64c4e694860066d7cc7965e216ee9664eb68f8473f403fb9f822f",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"1ddc6190c729bd063804f44d17b2238e",
					"shaderGLES",
					"92802cec9cd445742112576fdd0fa064.frag",
				],
				size: 2015,
				sha256:
					"a6e27da56677ca799e63f7144fa4fc33b29bb32fd2cc575e84422c79e473563a",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"bcd8034da69c2751c7f1a0f7a425a247",
					"shaderGLES",
					"0eee127078031973ada2a90d0a252800.frag",
				],
				size: 2015,
				sha256:
					"bd2dd0cf8dfc624ebbc634528153dc2116c928389c1022132ebd7886d748f405",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"9b40431a4d31d707b74a3a027fab580f",
					"shaderGLES",
					"331e77fb71e35262a81e41f2b19fe992.frag",
				],
				size: 7105,
				sha256:
					"7539870ef690fa9e3b6e1c089660cfebb68e75a782a4158bafd30cbd52c1f567",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"de79363965ffcaa1be774380f24f90b8",
					"shaderGLES",
					"cddc97f36a332f77795cdcf296ef7a68.frag",
				],
				size: 2986,
				sha256:
					"a2a3d2ce0cfa16056fd0b0c56f0c50324b3b5396a6568b71f9c22aed7cd71446",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"791922d3c2d0b86060fb10527f257d90",
					"shaderGLES",
					"d8ba6e87e93f74b74f0a03f64b7f8611.frag",
				],
				size: 440,
				sha256:
					"c9ce4fbb8c22993c4cf4203dbe16c059bef09a10c130ae22487731d1f311d159",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"f2bad7d45a38f1fb1568c814d8d5b3b1",
					"shaderGLES",
					"3d06103ffe52d04992827395399061e5.frag",
				],
				size: 136,
				sha256:
					"33453171b85711da8093db2bb135b1368914b48d3948021a92ba4e68937ebf87",
			},
			{
				segments: [
					"AmazingFeatureStrongSharpen",
					"Library",
					"ShaderData",
					"de0e728447ff37e98e6597ff5d257900",
					"shaderGLES",
					"52b1d5f3efe40e2af330fee36f3d67d8.frag",
				],
				size: 6927,
				sha256:
					"5fe0466cfd2e3e3e80afbfdb21928f600ce5849cf1ceef3cf1ee72777b7e1751",
			},
			{
				segments: [
					"AmazingFeatureStrongSharpen",
					"Library",
					"ShaderData",
					"653cb842b684840e1dd3eb0b276b71f9",
					"shaderGLES",
					"0416411ac9d8ce7057544173cb0b9088.frag",
				],
				size: 484,
				sha256:
					"93d9b683bf18120e390c440e5e8eef002b275b3297d18fbd974fdbad2447223a",
			},
			{
				segments: [
					"AmazingFeatureStrongSharpen",
					"Library",
					"ShaderData",
					"b0cdea4dc125bc5ae3a7bb7c5afd9ded",
					"shaderGLES",
					"59439219151e35d51bd9c24bc87be32f.frag",
				],
				size: 243,
				sha256:
					"1daa75c007305b9dd9142067d6d97db6c694d69367b6c8d672c96778eb64ba26",
			},
		],
		images: [
			{
				segments: ["AmazingFeature", "image", "filterCurve.png"],
				size: 3645,
				sha256:
					"2c9adaaccb9ffb3eb92b271dda8271dbe8a050312cdc7ebbeb14a41b33f09c37",
				width: 512,
				height: 512,
			},
			{
				segments: ["AmazingFeature", "image", "filterChroma_skin.png"],
				size: 359855,
				sha256:
					"2c9efdc9a02b33546d2fb61650d436567722d5bf635e03292f54629b3c291961",
				width: 512,
				height: 512,
			},
			{
				segments: ["AmazingFeature", "image", "filterChroma_bg.png"],
				size: 365757,
				sha256:
					"00e06271c3ffc5b183acdb9e3590062486b54b96892c7fc72f0e192d16d712ea",
				width: 512,
				height: 512,
			},
		],
		clips: [
			{
				file: "AmazingFeature/mp4/noise.mp4",
				size: 4211412,
				sha256:
					"6035a79cf84ea79799830dfb1a9f631f87cce20c826e7f4abf14eeb4e58ae44e",
				width: 600,
				height: 600,
				frames: 90,
				fps: 15,
			},
		],
	},
] as const;
