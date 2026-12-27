export const RETIME_PROFILES = [
	{
		"family": "face-prop",
		"kind": "face-follow",
		"effectId": "7399494094050823464",
		"name": "变速推镜",
		"resourceId": "7338347637009027618",
		"packageHash": "67cdf42290e1a549dddd71e9f7c04c1b",
		"category": "5913750",
		"vip": true,
		"slider": "effects_adjust_horizontal_shift",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_vertical_shift",
		"secondaryDefault": 0,
		"extraControls": [
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 1,
			},
			{
				"key": "effects_adjust_background_animation",
				"defaultValue": 1,
			},
			{
				"key": "effects_adjust_luminance",
				"defaultValue": 1,
			},
			{
				"key": "effects_adjust_range",
				"defaultValue": 0.7,
			},
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.33,
			},
		],
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"layout": "retime",
		"choreography": {
			"segments": ["AmazingFeature1", "lua", "SeekModeScript.lua"],
			"size": 24856,
			"sha256":
				"1b576f446a2c0340ac9aa7f5ea30b616518d8bf0afb1f9fb02077d0ac05e4f7e",
		},
		"animation": {
			"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiExportData.lua"],
			"size": 24574,
			"sha256":
				"faf3859f89376fc03138b7689043220c618fee6e4027dac6a6303292db2f1c98",
		},
		"controllers": [
			{
				"segments": ["AmazingFeature1", "alg", "AlgorithmMattingEdgeMask.js"],
				"size": 22938,
				"sha256":
					"f86ca4b4881839c46f96df90eb58f732b501188eabf51aff1c7905f867643da7",
			},
			{
				"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiManager.lua"],
				"size": 10693,
				"sha256":
					"87b1f3d668051a45ff581a00750c636c1131f8f9e4a8f906aad266820460af0b",
			},
			{
				"segments": [
					"AmazingFeature",
					"lua",
					"LumiFamily",
					"LumiParamsSetter.lua",
				],
				"size": 7466,
				"sha256":
					"32be0a06e39d52331db8f82e5430910a1df7878d0864560c411777489f77e6f2",
			},
			{
				"segments": [
					"AmazingFeature1",
					"Library",
					"ShaderData",
					"8c3761b4357f2e2d3cdca1d023b6bc74",
					"shaderGLES",
					"b83ff0ebffa9c76f032b79455954f226.frag",
				],
				"size": 1141,
				"sha256":
					"61542d1f97639dfec495ea1f06f47f547c77a27e362ff8cac7fa5583172911ce",
			},
		],
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"6aa137def219e332fa898b16e575faa2",
					"shaderGLES",
					"55c2b57c82b4255193376fd2c47b1a85.frag",
				],
				"size": 538,
				"sha256":
					"5f1f4c045727de9b15c7653956f63913c3dc9779456b0de5a0e18615ca0c2ab5",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"6a92314e6a1beacdfb09ffbb69de1b04",
					"shaderGLES",
					"0c63c83e4475ce897dd09dc8ef64b924.frag",
				],
				"size": 1077,
				"sha256":
					"9f6705aac56a7a6c3cace905cae04b600d9e9cd5827e5b307c88a1638d3894ee",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"e35ac161bb4a11c3bb7df96f8678a169",
					"shaderGLES",
					"965a7150ce68520fe5549e084c16eb48.frag",
				],
				"size": 2619,
				"sha256":
					"2bdefabc3d3dec5aace43fae861aaeb58a96344912fb4ba32a52aa6a773e5ab2",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"fe8050d841686b51fd225158600873d2",
					"shaderGLES",
					"a0483b83f33344e76c347f06a7621d44.frag",
				],
				"size": 2598,
				"sha256":
					"e4f743995f2ab4c03d1f6a86f8e2a2c65d9d8ba73f9c6e4744b46921f8082fc5",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"9cab8fa9724e2af2cb7dabb244153b70",
					"shaderGLES",
					"1ec60126ca52911dd4c04a5b9976284d.frag",
				],
				"size": 2619,
				"sha256":
					"06bddd377d73c8a958ba337a763e12b26751fad9e82cd44b6af4a66b6d22caf4",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"ba39a25637b60da6bfe690f59ede09cc",
					"shaderGLES",
					"f9ac352b332e514cb9ae95d929ca8ec6.frag",
				],
				"size": 2598,
				"sha256":
					"6c96ef3de0c32c2336903e9949b82eb89dd1ea0d6b95fb069023dbe9ff872360",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"f450849117d2c0c0e4241be24e0499b9",
					"shaderGLES",
					"7767625332dbcb45a2fdeb217398df26.frag",
				],
				"size": 3098,
				"sha256":
					"0eabd3d8bc9c0a0f655c6ab3181b54b8b0beec354f938c38dcc7b9429deabbb3",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"a209485872ea6740a44acf11a0ffd1c1",
					"shaderGLES",
					"fb86b19f2cd0c9e476e381ffb684acf6.frag",
				],
				"size": 922,
				"sha256":
					"d810e3d7ebe835479150dcfcb3f4f026fa16f2a05151b806da5cd18122da1221",
			},
		],
	},
] as const;
