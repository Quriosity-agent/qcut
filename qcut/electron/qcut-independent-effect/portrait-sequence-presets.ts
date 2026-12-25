export const PORTRAIT_SEQUENCES = [
	{
		name: "彩色碎彩",
		effectId: "7399497010971200820",
		resourceId: "7181402247824151099",
		packageHash: "0973ef417cdb8f1f76d55cf321c2030c",
		family: "portrait-effect",
		vip: true,
		requiresMatte: true,
		kind: "portrait-sequence",
		layout: "confetti",
		category: "5913780",
		slider: "effects_adjust_speed",
		defaultValue: 0.6,
		secondarySlider: "effects_adjust_size",
		secondaryDefault: 0,
		extraControls: [
			{
				key: "effects_adjust_intensity",
				defaultValue: 1,
			},
			{
				key: "effects_adjust_filter",
				defaultValue: 0.6,
			},
		],
		script: {
			segments: ["AmazingFeature", "lua", "SeekModeScript.lua"],
			size: 5141,
			sha256:
				"f48eed2ac840cbf2d39731ca71c25219b9d4604755c40fea4bf8fb977b6fe49c",
		},
		shaders: [
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"e2b50853cef4c1f8b3f801ffbac3ef92",
					"shaderGLES",
					"f3a6f2213443a6f2f94932bbf89da3e5.frag",
				],
				size: 631,
				sha256:
					"613faf958840d17a9212fd2744b449655e820091c322ee034ad0498a10893ee3",
			},
			{
				segments: [
					"filter",
					"Library",
					"ShaderData",
					"d6347bf037022e2453f4be50bb759035",
					"shaderGLES",
					"391fb80cdc292e6bde32e9de5469a62c.frag",
				],
				size: 1397,
				sha256:
					"b22973496af08278b9daca2df02da662e34a34ccc4da38530dbbdfd224f72665",
			},
		],
		streams: [
			{
				fps: 25,
				strips: [
					{
						directory: "AmazingFeature/seq/bg",
						prefix: "bg_",
						startIndex: 0,
						digits: 1,
						frames: 136,
						width: 720,
						height: 720,
						size: 1154100,
						sha256:
							"9c0e9e4508df0029abe2c6dbddf27443468763f3ea8cdd4a681c65e5dfcac100",
					},
				],
				paletteAlpha: true,
			},
			{
				fps: 25,
				strips: [
					{
						directory: "AmazingFeature/seq/fg",
						prefix: "fg_",
						startIndex: 0,
						digits: 1,
						frames: 136,
						width: 720,
						height: 720,
						size: 2039944,
						sha256:
							"edd13cdff8b3cc57ebf73ba76e7a29048ebe91448ff606e3bf09a93946fefa08",
					},
				],
				paletteAlpha: true,
			},
		],
		images: [
			{
				segments: ["filter", "image", "filter.png"],
				size: 297566,
				sha256:
					"be331d93638936dab42deea3104fc83dd314ad647506fb466f6934251154562e",
				width: 512,
				height: 512,
			},
		],
	},
	{
		name: "金币掉落",
		effectId: "7399498565791403304",
		resourceId: "7021362776404660743",
		packageHash: "163246d0394f5293ac9433ffacf115f0",
		family: "portrait-effect",
		vip: true,
		requiresMatte: true,
		kind: "portrait-sequence",
		layout: "coins",
		category: "5913857",
		slider: "effects_adjust_speed",
		defaultValue: 0.33330002427101135,
		secondarySlider: "effects_adjust_background_animation",
		secondaryDefault: 1,
		script: {
			segments: ["AmazingFeature", "lua", "SeekModeScript.lua"],
			size: 1430,
			sha256:
				"8f66ea41a6584e122e0321757e7bf271d668e435519e7634e9aa69cb15dbcca1",
		},
		shaders: [
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"2c001af113cd47175d8a893cad5ca128",
					"shaderGLES",
					"362ff1f65bad587184b8d42e8f2fb2b1.frag",
				],
				size: 13368,
				sha256:
					"c4d4a6eb3e988d3209a98c753bdb6b6c9dd11335237aa6bf1693b9f17dca40ed",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"bef4936997ac7e20c3f4785fa0929f42",
					"shaderGLES",
					"5d1e9bfe02ada25f7fbb1282cd63d620.frag",
				],
				size: 12164,
				sha256:
					"aa56e58ebc87e5f8d774036c4472d11daa9fbc0616f01de9b0ded2e060b33320",
			},
		],
		streams: [
			{
				fps: 16,
				strips: [
					{
						directory: "AmazingFeature/seq/hou",
						prefix: "hou_",
						startIndex: 0,
						digits: 3,
						frames: 71,
						width: 720,
						height: 720,
						size: 920982,
						sha256:
							"ac56d9b83d0e0d9989b2b4145081ca2a9c0074544767f29fbf7b75f4aefa75b1",
					},
				],
				paletteAlpha: true,
			},
			{
				fps: 16,
				strips: [
					{
						directory: "AmazingFeature/seq/qian",
						prefix: "qian_",
						startIndex: 0,
						digits: 3,
						frames: 71,
						width: 720,
						height: 720,
						size: 566779,
						sha256:
							"a268a3a84ea96cdf95c7759b37a558bdc334b22a88b34b838a79c0c38e20fad4",
					},
				],
				paletteAlpha: true,
			},
		],
		images: [],
	},
	{
		name: "霓虹爱心",
		effectId: "7399499074409467170",
		resourceId: "7194734553288675895",
		packageHash: "8b51f5aaf2e69dd1bfa647f2a6346fc4",
		family: "portrait-effect",
		vip: true,
		requiresMatte: true,
		kind: "portrait-sequence",
		layout: "neon",
		category: "5913857",
		slider: "effects_adjust_speed",
		defaultValue: 0.5,
		secondarySlider: "effects_adjust_filter",
		secondaryDefault: 0.5,
		script: {
			segments: ["AmazingFeature", "lua", "SeekModeScript.lua"],
			size: 1258,
			sha256:
				"68eeb29ea58009e8e00a72ce7c5e1656b5fe372f8af20f5b09ffe69dd492c744",
		},
		shaders: [
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"82a0500e2cc2fab7c60a1062a80945fb",
					"shaderGLES",
					"1fa879c41cbbfbf163db7df018b4bc79.frag",
				],
				size: 14576,
				sha256:
					"ba3d639525354b17a2fa4876546bc9d3a1ef75b45597d1b6944f956eb54333b8",
			},
		],
		streams: [
			{
				fps: 30,
				strips: [
					{
						directory: "AmazingFeature/seq/bgloop",
						prefix: "bgloop_",
						startIndex: 0,
						digits: 3,
						frames: 30,
						width: 800,
						height: 800,
						size: 4004078,
						sha256:
							"6ae9bee6d0c8e62c9710f5a06da452dcf6b133d18874875b7de7a45363f35d90",
					},
				],
				paletteAlpha: true,
			},
		],
		images: [
			{
				segments: ["AmazingFeature", "image", "filter.png"],
				size: 99705,
				sha256:
					"7680c3a54ff2b3426d3e5eb53f68e2838b55a4f53d6996c8778e7ba2310f5d77",
				width: 512,
				height: 512,
			},
		],
	},
	{
		name: "爱心光波",
		effectId: "7399498439479872802",
		resourceId: "7058944699737838116",
		packageHash: "449a88a322bc157f1c139401487b09c3",
		family: "portrait-effect",
		vip: false,
		requiresMatte: true,
		kind: "portrait-sequence",
		layout: "love",
		category: "5913857",
		slider: "effects_adjust_texture",
		defaultValue: 0.20430000126361847,
		secondarySlider: "effects_adjust_size",
		secondaryDefault: 0.7526999711990356,
		extraControls: [
			{
				key: "effects_adjust_intensity",
				defaultValue: 1,
			},
			{
				key: "effects_adjust_color",
				defaultValue: 0,
			},
		],
		script: {
			segments: ["AmazingFeature", "lua", "SeekModeScript.lua"],
			size: 1760,
			sha256:
				"93fa7ab8a801eb040648a72a8d664b9b77d98e05e0912f0661583e9648534e90",
		},
		shaders: [
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"79d5207e4f60cd510444bdefc2d0f027",
					"shaderGLES",
					"054da725660aae9837d545ce0d6d67a8.frag",
				],
				size: 3590,
				sha256:
					"ce2dc868dceed7d8f3b51b3a8a2165f113f551ad386874f64fa93a4d7f84202f",
			},
		],
		streams: [
			{
				fps: 1,
				strips: [
					{
						singleFile: true,
						directory: "AmazingFeature/image",
						prefix: "texture_map_lineardoge_000",
						startIndex: 0,
						digits: 1,
						frames: 1,
						width: 512,
						height: 512,
						size: 227976,
						sha256:
							"90604f6d2729dd7a1758636693fca98f23be860e3a16d729afe447917f9c5136",
					},
				],
				paletteAlpha: true,
			},
			{
				fps: 16,
				strips: [
					{
						directory: "AmazingFeature/seq/heart_matte",
						prefix: "heart_matte_",
						startIndex: 0,
						digits: 3,
						frames: 42,
						width: 512,
						height: 512,
						size: 4004673,
						sha256:
							"b088e56a5c2c24e239b733d2041c350bbe56d000d1bc1e9bd0ccacb94a03b657",
					},
				],
				paletteAlpha: true,
			},
		],
		images: [],
	},
	{
		name: "漩涡溶解",
		effectId: "7399497384079789327",
		resourceId: "7201020527501120057",
		packageHash: "aa024f433d1d5884148c5dd1c8f509c6",
		family: "portrait-effect",
		vip: true,
		requiresMatte: true,
		kind: "portrait-sequence",
		layout: "dissolve",
		category: "5913857",
		slider: "effects_adjust_distortion",
		defaultValue: 0.45,
		secondarySlider: "effects_adjust_speed",
		secondaryDefault: 0.45,
		extraControls: [
			{
				key: "effects_adjust_horizontal_shift",
				defaultValue: 0.45,
			},
			{
				key: "effects_adjust_vertical_shift",
				defaultValue: 0.25,
			},
			{
				key: "effects_adjust_size",
				defaultValue: 0.45,
			},
			{
				key: "effects_adjust_range",
				defaultValue: 0.45,
			},
		],
		script: {
			segments: ["AmazingFeature", "lua", "SeekModeScript.lua"],
			size: 4381,
			sha256:
				"aa5f51b02d022db35f9d8f7d2adf597b3250a68e3878788619a3ff3be30ae9f4",
		},
		shaders: [
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"004db0d43105e055aa1b73418ae10a3b",
					"shaderGLES",
					"299e2740343cccbc0936edd1af322f97.frag",
				],
				size: 217,
				sha256:
					"c2c2e7f041b198a2c1bc527e14dde1552fae2358da6e8c79c21a28ca66b17850",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"9eb0ad2f4c2302e353ee234b63b084b2",
					"shaderGLES",
					"b75f38847e40ec0a882ffaa9ffefd73c.frag",
				],
				size: 1896,
				sha256:
					"09ab2c81d2af6ad041b80a35439b6124b8f7889e6b87f16d86fe42c793e477a1",
			},
		],
		streams: [
			{
				fps: 30,
				strips: [
					{
						directory: "AmazingFeature/seq/xwrj",
						prefix: "xwrj_",
						startIndex: 0,
						digits: 3,
						frames: 48,
						width: 300,
						height: 300,
						size: 2717322,
						sha256:
							"826cd60c4e36fe062745da9f521478a32faa8dcd71c671ee06d2f6d9feb9d286",
					},
				],
				paletteAlpha: true,
			},
		],
		images: [],
	},
	{
		name: "闪闪",
		effectId: "7399492140297899264",
		resourceId: "6869625970437919246",
		packageHash: "dfd993196ed7157a13d23e9c080e96c4",
		family: "portrait-effect",
		vip: false,
		requiresMatte: true,
		kind: "portrait-sequence",
		layout: "sparkle",
		category: "5913751",
		slider: "effects_adjust_speed",
		defaultValue: 0.33,
		secondarySlider: "effects_adjust_filter",
		secondaryDefault: 1,
		script: {
			segments: ["AmazingFeature", "lua_render1", "SeekModeScript.lua"],
			size: 3045,
			sha256:
				"b03d0ddb5f8e4c19ff157dc66de68155c52efd51249071e22454070c9d61c0fc",
		},
		shaders: [
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"a0979ac0199e314e5798429a25dfface",
					"shaderGLES",
					"2ca38943d082d8ab0a01d0647dc55d20.frag",
				],
				size: 243,
				sha256:
					"1daa75c007305b9dd9142067d6d97db6c694d69367b6c8d672c96778eb64ba26",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"788d7be9283aa0bd64fb7b9979fd26db",
					"shaderGLES",
					"b172119ce9267a1f001af00a250219d7.frag",
				],
				size: 1301,
				sha256:
					"ca7396fca71e8cfabf9e36de75bd78f0d222f8d5bb41054dfdd14e4d10f7cee8",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"2036998f4ce4124ee51b669ab50b392b",
					"shaderGLES",
					"da664dc50abec7e4a66440ff8c68cadf.frag",
				],
				size: 2054,
				sha256:
					"1ac37e2f7d6728532e0aa613d3bd401600a1e8ec0ecb6e81b77f1f957ba34c60",
			},
		],
		streams: [
			{
				fps: 8,
				strips: [
					{
						directory: "AmazingFeature/image",
						prefix: "suizuan_",
						startIndex: 0,
						digits: 5,
						frames: 16,
						width: 720,
						height: 720,
						size: 3796949,
						sha256:
							"539e3a6e5b6dcd71cc129b6235384c1163c73fb4141e8d1fac3ae929890e5ea7",
					},
				],
				straightAlpha: true,
			},
		],
		images: [
			{
				segments: ["AmazingFeature", "image", "filter.png"],
				size: 256171,
				sha256:
					"ad74ff913c156a9ddd74b1ac628bf114bff2613d41c94bd7809fff1032ca8921",
				width: 512,
				height: 512,
			},
		],
	},
] as const;
