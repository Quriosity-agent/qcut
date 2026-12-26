const base = {
	family: "portrait-effect",
	kind: "body-trigger",
	category: "34207",
	vip: false,
	defaultDurationMs: 3000,
	slider: "effects_adjust_speed",
	defaultValue: 0.33,
} as const;
const pose = {
	secondarySlider: "effects_adjust_vertical_shift",
	secondaryDefault: 0.5,
	extraControls: [
		{ key: "effects_adjust_size", defaultValue: 0.5 },
		{ key: "effects_adjust_color", defaultValue: 1 },
	],
	needsPose: true,
} as const;
function material({
	file,
	directory,
	sha256,
	size,
}: {
	file: string;
	directory?: string;
	sha256: string;
	size: number;
}) {
	return {
		segments: [
			"AmazingFeature",
			...(directory
				? ["Library", "ShaderData", directory, "shaderGLES"]
				: ["xshader"]),
			file,
		],
		sha256,
		size,
	};
}
function sequence({
	name,
	frames,
	size,
	sha256,
	dimension = 500,
	folder = name,
}: {
	name: string;
	folder?: string;
	dimension?: number;
	frames: number;
	size: number;
	sha256: string;
}) {
	return {
		fps: 16,
		paletteAlpha: true,
		strips: [
			{
				directory: "AmazingFeature/seq/" + folder,
				prefix: name + "_",
				digits: 5,
				width: dimension,
				height: dimension === 360 ? 640 : dimension,
				frames,
				size,
				sha256,
			},
		],
	};
}
export const TRIGGER_PROFILES = [
	{
		...base,
		...pose,
		effectId: "7399498631331515663",
		name: "气泡 II",
		resourceId: "6999560859986956813",
		packageHash: "1b75e11acadf9069723dc387751d68c5",
		requiresMatte: true,
		script: {
			segments: ["AmazingFeature", "lua", "SeekModeScript.lua"],
			size: 50684,
			sha256:
				"f2844b0fc0a134b70c6505aa9f7a2a1a2e2463e9bdc5b970ed1b41b6e0d8df18",
		},
		layout: "bubbles-right",
		joint: 12,
		offset: [-0.3, 0.7],
		rest: [-0.225, 0.159375],
		streams: [
			sequence({
				name: "8-paopao",
				dimension: 500,
				frames: 22,
				size: 249826,
				sha256:
					"75ae75ac7768b7059d24f030fa9aaa4a49fc48f01d6735fdd9f1dc707cc892e7",
			}),
		],
		shaders: [
			material({
				file: "gles2_sprite2d_alphamatting.frag",
				size: 1214,
				sha256:
					"2500feacdd6b9e85a0e12278150964c60ae158cc750ac22b7ba700ec948632e2",
			}),
			material({
				file: "pass1.frag",
				size: 1097,
				sha256:
					"164362de4314feb939efc8ae357a0e277254b81bd8ebc0771453993e25c5a2f9",
			}),
		],
	},
	{
		...base,
		...pose,
		effectId: "7399497474165001487",
		name: "气泡 I",
		resourceId: "6999560743653741087",
		packageHash: "eb87fe879998591db23e4ff99a73aaf4",
		requiresMatte: true,
		script: {
			segments: ["AmazingFeature", "lua", "SeekModeScript.lua"],
			size: 50668,
			sha256:
				"f5656b6e58bdc3e5c10cb84174a4d076728c3a608779a23a588fbc07692d03da",
		},
		layout: "bubbles-left",
		joint: 9,
		offset: [0.3, 0.6],
		rest: [0.209375, -0.14375],
		streams: [
			sequence({
				name: "7-paopao",
				dimension: 500,
				frames: 22,
				size: 235261,
				sha256:
					"9428be4a601de5e397942dbdbea43d34d4891c50faf69be9084b84e77eb71a5e",
			}),
		],
		shaders: [
			material({
				file: "201a0ae2e1825d070f526607b0b69a99.frag",
				size: 1214,
				sha256:
					"2500feacdd6b9e85a0e12278150964c60ae158cc750ac22b7ba700ec948632e2",
				directory: "51c8f42c52f38a4080fe2bf7e5c6e177",
			}),
			material({
				file: "5bc8f7bc8068f5691f93baa8db6fafac.frag",
				size: 1097,
				sha256:
					"164362de4314feb939efc8ae357a0e277254b81bd8ebc0771453993e25c5a2f9",
				directory: "cb81dc31b0cc43684465d8d2143ed88d",
			}),
		],
	},
	{
		...base,
		...pose,
		effectId: "7399497650585832738",
		name: "BOOM！",
		resourceId: "6999560597230588429",
		packageHash: "cfb4e61f0e6d89e81951b9fbf621df38",
		requiresMatte: true,
		script: {
			segments: ["AmazingFeature", "lua", "SeekModeScript.lua"],
			size: 50321,
			sha256:
				"8f57fe1c320d8a63d1477a9c65cf0eeb1e06334c194550f8960b94347ace8ecc",
		},
		layout: "burst",
		streams: [
			sequence({
				name: "4-zhadan",
				dimension: 500,
				frames: 18,
				size: 240674,
				sha256:
					"1d6a4b0073504c290238a6b4fa9f65e0bb4b3c1a1aa7e3a5b6e1af3fa2aba77d",
			}),
			sequence({
				name: "4-zc",
				folder: "4-zc_2",
				dimension: 360,
				frames: 19,
				size: 427499,
				sha256:
					"c774718aef58e6c7a227df22ebcc376c9c9a46b2bdc0822fc939b9ef58e06c14",
			}),
			sequence({
				name: "4-boom",
				dimension: 500,
				frames: 15,
				size: 246801,
				sha256:
					"30ebc30ce1b70be5b1bd10d77e5849d49561390ef11cc26b4ea2f54cf06a5bad",
			}),
		],
		shaders: [
			material({
				file: "eccc94847f57835f77049f6860641a36.frag",
				size: 1062,
				sha256:
					"e977f3fcc7b62b634eeba04e8cf6af31e7255157401efdaeeb4cd9a53e6162e5",
				directory: "a6fd08512d17d10d130f3b38ef298835",
			}),
			material({
				file: "223dbb33aac15f5ff4e813810e407d4a.frag",
				size: 2804,
				sha256:
					"a8889d205e17feca2742ed24fd7999a5b4adb741207a34afff5f2a91f7ef8ad3",
				directory: "ee1b4a5e851f4c33e716b3ca0fd8ca44",
			}),
			material({
				file: "892d266b570dcaced021b0259431ff61.frag",
				size: 1097,
				sha256:
					"164362de4314feb939efc8ae357a0e277254b81bd8ebc0771453993e25c5a2f9",
				directory: "899ca4bf8ad804526f6b3f0d26fe12ab",
			}),
		],
	},
	{
		...base,
		effectId: "7399497962767912226",
		name: "电击",
		resourceId: "6999560974638256671",
		packageHash: "9232c79c8950081c837780a83273a9a8",
		requiresMatte: true,
		secondarySlider: "effects_adjust_color",
		secondaryDefault: 1,
		script: {
			segments: ["AmazingFeature", "lua", "SeekModeScript.lua"],
			size: 50611,
			sha256:
				"54c8305270db90a61cb96d715ce084d96624f1e67520dfbd96138b4f0f4ab1f6",
		},
		layout: "shock",
		needsPose: false,
		streams: [
			sequence({
				name: "9-zc",
				dimension: 360,
				frames: 12,
				size: 313245,
				sha256:
					"7094c481dc87a1c2aa81af730e7fb0d430e47036dd9d5bc132bbef06c771ae2b",
			}),
		],
		shaders: [
			material({
				file: "adffa8d17b59546d7781e9e0ac32e95b.frag",
				size: 2804,
				sha256:
					"a8889d205e17feca2742ed24fd7999a5b4adb741207a34afff5f2a91f7ef8ad3",
				directory: "07f2933f3bb887da5804e84f4721630d",
			}),
			material({
				file: "2440c66a80e929fbc0165d483af6f9f3.frag",
				size: 1097,
				sha256:
					"164362de4314feb939efc8ae357a0e277254b81bd8ebc0771453993e25c5a2f9",
				directory: "7e77c29df2ccc6e41fde17c3328c3428",
			}),
		],
	},
	{
		...base,
		...pose,
		effectId: "7399498722423508264",
		name: "闪电炸裂",
		resourceId: "6999539022812942884",
		packageHash: "e8cf7ff9c724ded3e75c1330c5e141cc",
		requiresMatte: false,
		script: {
			segments: ["AmazingFeature", "lua", "SeekModeScript.lua"],
			size: 50160,
			sha256:
				"6dd1e700f53e1b6299da9ae11cd5169b10863967bf00a39a0b74ce76b6cddd2b",
		},
		layout: "strike",
		joint: 13,
		offset: [0, 0],
		rest: [0, -0.7],
		streams: [
			sequence({
				name: "3-xia1",
				dimension: 400,
				frames: 15,
				size: 119559,
				sha256:
					"10bbb1938fc666d5555fdfe04abafc87cab2a6b19f2c5a265f39ecae800851d1",
			}),
		],
		shaders: [
			material({
				file: "6963ae966427769b708d34aac0faed6b.frag",
				size: 1062,
				sha256:
					"e977f3fcc7b62b634eeba04e8cf6af31e7255157401efdaeeb4cd9a53e6162e5",
				directory: "07ce0a7dcf3e0b69ba745a59e68fe070",
			}),
			material({
				file: "5f3893e5d792b7ca9e8d036c0f68ff03.frag",
				size: 3986,
				sha256:
					"b7e71ca4dda026abdfc6f3451615d12834c6bac890942cb7f74e860f1a8e109b",
				directory: "e06b94db44a7ea614bf39e099298bc5a",
			}),
		],
	},
] as const;
