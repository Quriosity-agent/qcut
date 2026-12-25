export const PORTRAIT_OVERLAYS = [
	{
		name: "漩涡",
		effectId: "7399498363231620404",
		resourceId: "7007639691797205511",
		packageHash: "ab55c90ea6f305728a66077356d66395",
		family: "portrait-effect",
		vip: false,
		requiresMatte: true,
		kind: "portrait-overlay",
		category: "34204",
		slider: "effects_adjust_speed",
		defaultValue: 0.33,
		secondarySlider: "effects_adjust_color",
		secondaryDefault: 1,
		script: {
			segments: ["cleanAvatar3D", "lua", "anim", "SeekModeScript.lua"],
			size: 7195,
			sha256:
				"e971e1fd4de7573128eea2a664a0907f529680a7c91e5cd32e84ca84fe5b3903",
		},
		shaders: [
			{
				segments: [
					"cleanAvatar3D",
					"Library",
					"ShaderData",
					"bb8c98d1dd2b0516744c7ff1568f22d8",
					"shaderGLES",
					"543e8828c6d7773758c2610b37fa35bb.frag",
				],
				size: 10093,
				sha256:
					"2c547b16f01b34daf78562415354f08c6c8928789a78a846cbea7777240ab2e7",
			},
			{
				segments: [
					"cleanAvatar3D",
					"Library",
					"ShaderData",
					"875f93199ae2f178b29a191ec8d49540",
					"shaderGLES",
					"9267c8536c4378bf0d1f47dd02746687.frag",
				],
				size: 998,
				sha256:
					"177540430545eadf12eb50ca18df8a1db2fd43c59a83bb55f03c6ea9dab9edf1",
			},
		],
		streams: [
			{
				fps: 16,
				strips: [
					{
						directory: "cleanAvatar3D/seq/1-waiquan_2",
						prefix: "1-waiquan_",
						startIndex: 0,
						digits: 5,
						frames: 13,
						width: 180,
						height: 320,
						size: 644589,
						sha256:
							"998e8d095848a033608b4020ccbeffb709eeb957198ea0d23383f41bb9409a92",
					},
				],
				rgbaAlpha: true,
			},
		],
	},
	{
		name: "火焰环绕",
		effectId: "7399497930668920104",
		resourceId: "7009186695157387784",
		packageHash: "c26fc60ebae36cdb4fd33dd7629c1c27",
		family: "portrait-effect",
		vip: false,
		requiresMatte: true,
		kind: "portrait-overlay",
		category: "34204",
		slider: "effects_adjust_speed",
		defaultValue: 0.33,
		secondarySlider: "effects_adjust_color",
		secondaryDefault: 1,
		script: {
			segments: ["cleanAvatar3D", "lua", "anim", "SeekModeScript.lua"],
			size: 7195,
			sha256:
				"e971e1fd4de7573128eea2a664a0907f529680a7c91e5cd32e84ca84fe5b3903",
		},
		shaders: [
			{
				segments: [
					"cleanAvatar3D",
					"Library",
					"ShaderData",
					"5819308229ad8a6ef83b8376a6b607e9",
					"shaderGLES",
					"b998abb0ea8104436d88ea1075de840f.frag",
				],
				size: 10093,
				sha256:
					"2c547b16f01b34daf78562415354f08c6c8928789a78a846cbea7777240ab2e7",
			},
			{
				segments: [
					"cleanAvatar3D",
					"Library",
					"ShaderData",
					"6b352d9011c406932351c70ce4e96270",
					"shaderGLES",
					"1c2370484ebad258a03b72a28e7b42b5.frag",
				],
				size: 949,
				sha256:
					"5915de49760935e70075e991b63bccb634d4e0a82c791c3ed554f5b581cd5fe1",
			},
		],
		streams: [
			{
				fps: 25,
				strips: [
					{
						directory: "cleanAvatar3D/seq/4-zhuan",
						prefix: "4-zhuan_",
						startIndex: 0,
						digits: 5,
						frames: 26,
						width: 360,
						height: 640,
						size: 687839,
						sha256:
							"2167ffd1964adbb542b1de87b6b6ec7f8c0702ab6c469f482207da074415448f",
					},
				],
				paletteAlpha: true,
			},
		],
	},
	{
		name: "声波",
		effectId: "7399498621416230196",
		resourceId: "7008055446397260319",
		packageHash: "f571ce1edf47367c892b66dcbba226f0",
		family: "portrait-effect",
		vip: false,
		requiresMatte: true,
		kind: "sound-wave",
		category: "34204",
		slider: "effects_adjust_color",
		defaultValue: 1,
		script: {
			segments: ["cleanAvatar3D", "lua", "anim", "SeekModeScript.lua"],
			size: 8929,
			sha256:
				"b977ba54cd5484b61e9d9d04da8d254b6078e436716b722dee3cad6c24730ad0",
		},
		shaders: [
			{
				segments: [
					"cleanAvatar3D",
					"Library",
					"ShaderData",
					"9f37424ab7abab8e361666fcc74adfdf",
					"shaderGLES",
					"77effb914572aa26b914b0a13d116c16.frag",
				],
				size: 10217,
				sha256:
					"09c04fec9a5d4556581487b4874172790a8c848affd3a5f6680a80809af7d000",
			},
			{
				segments: [
					"cleanAvatar3D",
					"Library",
					"ShaderData",
					"220548324c8556bf89105d1801bd0df3",
					"shaderGLES",
					"acd48d8ce3d58247107b3790e7f70518.frag",
				],
				size: 4203,
				sha256:
					"724eef8c5ce03d005cee8b22304750e7ba7ac90de4c76011458550752fdc71c9",
			},
			{
				segments: [
					"cleanAvatar3D",
					"Library",
					"ShaderData",
					"b3b05d32d6c76d6bbbca10b4c21db8f1",
					"shaderGLES",
					"5c159a536941f991a4ab2691c05559a1.frag",
				],
				size: 670,
				sha256:
					"719fb7292791b479187000c6e16413025b3c78e32ed6e32cb0e2220e1a926bda",
			},
		],
		streams: [
			{
				fps: 16,
				strips: [
					{
						directory: "cleanAvatar3D/seq/9-gc_2",
						prefix: "9-gc_",
						startIndex: 242,
						digits: 5,
						frames: 29,
						width: 48,
						height: 86,
						size: 166659,
						sha256:
							"67fde8d594c305b5c79744e475ab1c56353a46e0a2c0b07eb55fe41bbd305607",
					},
				],
				rgbaAlpha: true,
			},
		],
	},
] as const;
