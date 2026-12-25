export const PORTRAIT_EDGES = [
	{
		name: "RGB描边",
		effectId: "7399493259246046498",
		resourceId: "6922698007653650957",
		packageHash: "8ef9fa1b941b76c18c8fdc3e126a73dc",
		family: "portrait-effect",
		vip: false,
		requiresMatte: true,
		kind: "rgb-outline",
		category: "7730",
		slider: "effects_adjust_speed",
		defaultValue: 0.67,
		secondarySlider: "effects_adjust_horizontal_shift",
		secondaryDefault: 1,
		extraControls: [
			{
				key: "effects_adjust_vertical_shift",
				defaultValue: 0.5,
			},
		],
		script: {
			segments: ["AmazingFeature", "lua", "SeekModeScript.lua"],
			size: 3677,
			sha256:
				"43813688d14d1c72f9a63d33d2e4d946dcbce21b8fe345904f4bd6c52cf8c149",
		},
		shaders: [
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"90bd17b9542acf92b0680e972963fc3d",
					"shaderGLES",
					"a4ddc6def3ae91d8dda3909fe2c81c72.frag",
				],
				size: 1274,
				sha256:
					"1470b27e53846787102be0402d8b1df053d23da0de11876a1437809c15b40864",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"edf034960081b0d6cfeb3fb09b11d86b",
					"shaderGLES",
					"233bcc5c1dcb775b1dfa287ac2501021.frag",
				],
				size: 4941,
				sha256:
					"a36aa978115de49d4412e44ba83aecc57554923bded24d4ea91136f758ead13b",
			},
		],
	},
	{
		name: "背景拖影",
		effectId: "7399498795962141987",
		resourceId: "7012512877038801415",
		packageHash: "75f9a7ef964d760be79f6ab7af5f2803",
		family: "portrait-effect",
		vip: false,
		requiresMatte: true,
		kind: "backdrop-trail",
		category: "34207",
		slider: "effects_adjust_horizontal_shift",
		defaultValue: 0.7,
		secondarySlider: "effects_adjust_intensity",
		secondaryDefault: 0.85,
		extraControls: [],
		script: {
			segments: ["AmazingFeature", "lua", "SeekModeScript.lua"],
			size: 3805,
			sha256:
				"635f230575c892c60f6350ddf766130cfc374824cb24316e6f9c5e357ed7f466",
		},
		shaders: [
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"0cc84527406b4035956d8bbda3918b78",
					"shaderGLES",
					"a7c63a0810fa562c5bd31ba493cb7c41.frag",
				],
				size: 567,
				sha256:
					"a9913c31d59f22b6795d8bfc15882843f3554814dad9eea36a5fbd4bd2fade43",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"3b05bef3fa308b1242538a8960bca950",
					"shaderGLES",
					"e5aa43b76fc299f8c8f48417b960c326.frag",
				],
				size: 1218,
				sha256:
					"c050017319f5c69e4a00773c757e91ba7862599324d2e2497e2cc5a4a1ea946c",
			},
			{
				segments: [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"7cc47cf7beee95044bc1735df33357a4",
					"shaderGLES",
					"10a8a5b4d1ee7a9cfc092117f0a5dd52.frag",
				],
				size: 1411,
				sha256:
					"91606dc9a045f40f1f0ebeb53c3992114d6af2e8365e34f34f05d2922d29e9fe",
			},
		],
	},
] as const;
