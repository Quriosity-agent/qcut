import { PORTRAIT_STAGES } from "./portrait-stage-presets.js";
export const PORTRAIT_SPLITS = [
	...PORTRAIT_STAGES,
	{
		"family": "portrait-effect",
		"kind": "portrait-split",
		"effectId": "7399498303076977960",
		"name": "波点分身",
		"resourceId": "7086779590768595469",
		"packageHash": "a52e60ad3059702e9552c0a43f756a00",
		"category": "34207",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_color",
		"defaultValue": 0.6,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.25,
		"extraControls": [
			{
				"key": "effects_adjust_range",
				"defaultValue": 0,
			},
			{
				"key": "effects_adjust_horizontal_shift",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_filter",
				"defaultValue": 0.5,
			},
		],
		"layout": "halftone",
		"short": 360,
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 7051,
			"sha256":
				"842b329620f03a5f0b1a2180734750aa795d28ab5a1be3b8b4dae19ee26595b7",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"fb06e6d186cb155aaaf459cf20fff6e4",
					"shaderGLES",
					"f8ba8d96f7716a4431f0b5458eb8698a.frag",
				],
				"size": 2420,
				"sha256":
					"4ca2c58ac13995a76b52d8a8fc0820e87638a3f485125a1d8e80f512556979a2",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"ce9c171bafaf34affec5aec365c88da0",
					"shaderGLES",
					"ab66c3c5f6c10ba4aa5babfb0607322e.frag",
				],
				"size": 1426,
				"sha256":
					"62c86771486cd72cceb2e835042418b84eb76b99f2b2069b0e595f005a6811f7",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"af9389b3def90f9369525d12bec046c5",
					"shaderGLES",
					"3da0a6832ba3f8bae99de6ab23214eb6.frag",
				],
				"size": 2115,
				"sha256":
					"b140ab2fc03de9523ddc5204bdb0a7cd3e24b7377a21fc040024e7c05ce668eb",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"aabcd729db7e2341cc186cb879def67b",
					"shaderGLES",
					"5ed0cb0d5072ee8a4d857bff0fb8c5c5.frag",
				],
				"size": 344,
				"sha256":
					"abba0a966bab57867c08cd0eafb29b3e045a55cf9bbd5bc8ec75bd56ff1508a8",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"45a28ed193c68991d48cc9a51560a3e9",
					"shaderGLES",
					"f7f8c02ab7538408dbe440c0674138e4.frag",
				],
				"size": 3282,
				"sha256":
					"74160bb24d6915cf6f606f9c6c2cd3b27146a6bda47d0f05c8f5048194fc76d5",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"38d7b74d9fbff3eeed2ddcaecc923687",
					"shaderGLES",
					"950afa330434477cf326aab59f343e3e.frag",
				],
				"size": 416,
				"sha256":
					"46f2044a112e901c1b1484a86b1b15311c7000f7d243200f42334b0eed92b7c4",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"2f83464cfe89b20ce4168ae7a2300f5a",
					"shaderGLES",
					"6110630e36f2f84cbf9068a15e561d74.frag",
				],
				"size": 3240,
				"sha256":
					"67e6a0d277ec3d9f3f9a8fd043731328692e93262aa2a2646107b5c2eda2dde0",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"2635226531d473a5b8b10999de5e771d",
					"shaderGLES",
					"3b7f4932280404f174fa3549e7384b50.frag",
				],
				"size": 447,
				"sha256":
					"4239da8320f122fcedd3607b9569e1b7bc0334e0b9aacce7d411852cf7f54732",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"14e8b3d3ebe9ec1321d1ed31a1032c9d",
					"shaderGLES",
					"c54a42d51a15502d7e728c4218cbc9c2.frag",
				],
				"size": 2645,
				"sha256":
					"aa18c39b1b75def0f9fddf7e64956d5affaefcb00c1d2f0179dd810de7576023",
			},
		],
		"images": [
			{
				"segments": ["AmazingFeature", "images", "color.png"],
				"size": 251,
				"sha256":
					"80bbe02dd16c644f0337264d4e5bf65256c4b4e0f9e4fc56cac10159075a69fd",
				"width": 300,
				"height": 1,
			},
			{
				"segments": ["AmazingFeature", "images", "color2.png"],
				"size": 294,
				"sha256":
					"bded23df76431879653c55287948070e6fc9698cc5ce6bc137a7fee573e2a7c9",
				"width": 300,
				"height": 1,
			},
			{
				"segments": ["AmazingFeature", "images", "filter.png"],
				"size": 247943,
				"sha256":
					"bf07eb3e12b8b1bf96b1708aef8bc959b66a47233c8e8e8bc4895324a5f37b91",
				"width": 512,
				"height": 512,
			},
		],
	},
	{
		"family": "portrait-effect",
		"kind": "portrait-split",
		"effectId": "7399497848661855540",
		"name": "移形幻影 I",
		"resourceId": "7201010922742092325",
		"packageHash": "15b49c67650f93e8889b285ab1caf642",
		"category": "40521",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_rotate",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_blur",
		"secondaryDefault": 1,
		"extraControls": [
			{
				"key": "effects_adjust_speed",
				"defaultValue": 1,
			},
		],
		"layout": "drift",
		"short": 128,
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 11610,
			"sha256":
				"0e2b58d53101b8ee2683f2f940835aa43fd7517c83f93b0b33a510537399fea8",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"a0b7b24e0ba7127c70449e28a4340cda",
					"shaderGLES",
					"28dce7f48624fe2a1e7eeba4ce4447d1.frag",
				],
				"size": 2166,
				"sha256":
					"4656a26743574242579e3a8a3db44219b08bf7c06901da750f9c08f6d0480340",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"920e57e39f8eaac75832cfb5b410dfab",
					"shaderGLES",
					"1a61226b48b5381e71fd0e99c2b2f523.frag",
				],
				"size": 303,
				"sha256":
					"ca9798c7682bd696c6c08be6c1f026c3cd6854b25283386e5ce121d7f1cbefbe",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"907d7640600f2202c8ec778a6fefe75c",
					"shaderGLES",
					"1b4c4fc263e2117fb371685cf678b2d9.frag",
				],
				"size": 3128,
				"sha256":
					"7d4b4b8767ad87990f8b65c2b68b7b62f44c9893ccb18c6677c603dc661b37f6",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"67925351ac0d04d7f7fb843b91d7b78d",
					"shaderGLES",
					"a0cd711e64cf433d0a903f71acb97b13.frag",
				],
				"size": 289,
				"sha256":
					"942ac13fc27e06ea41f110dfd59b577cb8356aaa7ee6f8e752759372ae39cae2",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"59244dab94c32745555559c0a6380332",
					"shaderGLES",
					"94169513f77056119a5eb28511e8ca44.frag",
				],
				"size": 1041,
				"sha256":
					"c8285f544b1e547b20f76248afe054f56cbd6e908bfd0d0d75c45451e9a9268e",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"56e015f9d80b66aa1c39bd0858bca41b",
					"shaderGLES",
					"bc25769c95d2681fb31716d370fbbcab.frag",
				],
				"size": 952,
				"sha256":
					"f97f7f91e8de951c9c2046201714ceebc586c20e3bc8fca8e43221a9978b8ef2",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"28d1f3859dd23635d06ebb292e5102f0",
					"shaderGLES",
					"a8b13a5e1e6d72155c957a7e79d82f35.frag",
				],
				"size": 311,
				"sha256":
					"c13926add3838f109292b644cbd5ab83e43b6d744b5abe2174a70eb9cdac94a6",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"026e000326679a260f662972c39cc6d3",
					"shaderGLES",
					"2181d96da1fdb64f8c637b28f7647a51.frag",
				],
				"size": 2102,
				"sha256":
					"14e166acb14fddd99acbd351442240bc7a5e75771b63fa24879bcedd66441163",
			},
		],
	},
	{
		"family": "portrait-effect",
		"kind": "portrait-split",
		"effectId": "7399498893894896936",
		"name": "发光分身",
		"resourceId": "7233250530292666939",
		"packageHash": "45e42de6a09f8fa7bd68abb299c429cb",
		"category": "40521",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_color",
		"defaultValue": 0.84,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.8,
		"extraControls": [
			{
				"key": "effects_adjust_horizontal_shift",
				"defaultValue": 0.35,
			},
			{
				"key": "effects_adjust_size",
				"defaultValue": 0.10220000147819519,
			},
			{
				"key": "effects_adjust_distortion",
				"defaultValue": 0.3,
			},
		],
		"layout": "glow",
		"short": 128,
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 7772,
			"sha256":
				"fc675086369e4fcaa7cd3c387101a8347764cdc74c030a07ab2891ba1fddc38c",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"fb0d27cb57c059ec578f38c16a538406",
					"shaderGLES",
					"c2f89efd60784765d5c49e808b84c287.frag",
				],
				"size": 1864,
				"sha256":
					"45ccd7a302f30cf3fe87b01ec53fc63f4b72e7bb9d28af389d6eca3e71ad5f94",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"f162f8cfb2893da880ae6142a092da78",
					"shaderGLES",
					"15832e2c9ccfd8a7165cd082fe7b6fc2.frag",
				],
				"size": 1637,
				"sha256":
					"591d73cb538dd81c5ff9d79236f4e296b8f03fb075dc030a1bd8daae66379f6d",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"e5208defd287bb9b59da6f02abaf5822",
					"shaderGLES",
					"bb5ecb78f0a4591e76940c12e04a7ecd.frag",
				],
				"size": 1098,
				"sha256":
					"136cbe4cc6f60084abae2aa2ad10a61984195c5997363add24dcc12e7220d459",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"b2806adf31de3d8c9f53a0ef7e40ef74",
					"shaderGLES",
					"2f9f096b531520ab370ed2a5fdf6eef5.frag",
				],
				"size": 294,
				"sha256":
					"992ce7d6ea787f4cf181ddb97ab7ffac815b42ff6c6caaa914a9e6ebbe7db087",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"553a97027242d56f7f1d827315509fed",
					"shaderGLES",
					"e6fa134df15c3d6f005308021bf1681b.frag",
				],
				"size": 2185,
				"sha256":
					"4a5ec6ab26b1d7a215f27d3705e169507fc0cc36ec5bf01ee91de251d502ea7f",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"2738cc869335088db3ee4b2fd8cba136",
					"shaderGLES",
					"87317c36da2e6d227d3c4c0dcc054a37.frag",
				],
				"size": 2007,
				"sha256":
					"81f6222bd2e21dcd3e86d163bffcbd8f1f5c1e4758f3251a7ce1830319876aab",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"0ac022801542fc044f4e0e78fc93a92f",
					"shaderGLES",
					"26439224accc8e70dea1777877362bf5.frag",
				],
				"size": 5515,
				"sha256":
					"eb6b3c83005704aed38b9fc1edac5c7e0a1c90fce59b9135941d01b024d696a5",
			},
		],
		"controller": {
			"segments": [
				"AmazingFeature",
				"effects",
				"Deep_Glow",
				"Lua",
				"GlowBlurLayerScript.lua",
			],
			"size": 1732,
			"sha256":
				"98280d66ea3995c569ba26ca059359ed44322720b4578979c23fbf2cea033161",
		},
		"images": [
			{
				"segments": ["AmazingFeature", "image", "colLine.png"],
				"size": 4814,
				"sha256":
					"9894c60c5c7fe181b5c7aeaeb093c9b55c5cfbda888f4d59a52ac22fffd5d146",
				"width": 750,
				"height": 3,
			},
		],
	},
] as const;
