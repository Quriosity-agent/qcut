export const PORTRAIT_STROKES = [
	{
		"family": "portrait-effect",
		"kind": "portrait-stroke",
		"effectId": "7399498031822884130",
		"name": "流光描边",
		"resourceId": "7156203771352060424",
		"packageHash": "d15c379475bf6dd779f062497e517f33",
		"category": "34207",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_intensity",
		"defaultValue": 0.85,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0.15,
		"extraControls": [
			{
				"key": "effects_adjust_range",
				"defaultValue": 0.33,
			},
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.33,
			},
			{
				"key": "effects_adjust_background_animation",
				"defaultValue": 0.25,
			},
			{
				"key": "effects_adjust_color",
				"defaultValue": 0,
			},
		],
		"layout": "chase",
		"short": 360,
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 11041,
			"sha256":
				"ff46ffde57fc86581ec53cb00ae6b4a2e704dffe3992856ee0e67abf788f18a7",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"93fab58ed8b4544fe48d335996d74f13",
					"shaderGLES",
					"9e7c39745869cda0de1bd142afa77623.frag",
				],
				"size": 2217,
				"sha256":
					"2f72a70b2c8cadbb479b02dd925ba1048fe68ecfb9f6185990b8740b9c84918d",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"8fb11925b8bc7554dd3429b40c5b3e35",
					"shaderGLES",
					"1025a1a6132ed8eb4f7ee6970d1de6b6.frag",
				],
				"size": 1436,
				"sha256":
					"508255f8e35c7a865288c00d53546d17ef42d7e0e3c7b03f3d38711757aea7fa",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"3daa4cde2f7ffd52ae021c4a0917c26d",
					"shaderGLES",
					"e93ae63df01f40a4af50c03d84e7a891.frag",
				],
				"size": 8404,
				"sha256":
					"3866186e7c95b977064d8e89e41699b1a231f1575fda0125cae28e173b0a99e2",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"1a03937164b691c4035a181376204bd6",
					"shaderGLES",
					"3c85f196b2af1e45dfe83bb785c69726.frag",
				],
				"size": 1719,
				"sha256":
					"b4fbf88b22a63bc0cf0aac076f8568752edf63327fbd883edd6c272447cee523",
			},
		],
	},
	{
		"family": "portrait-effect",
		"kind": "portrait-stroke",
		"effectId": "7399498693008837903",
		"name": "手写描边",
		"resourceId": "7108559446065811998",
		"packageHash": "1a57a17b8b89a48bdd1066a79b82212a",
		"category": "34207",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_color",
		"defaultValue": 0.2,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0.21,
		"extraControls": [
			{
				"key": "effects_adjust_vertical_shift",
				"defaultValue": 0.2,
			},
			{
				"key": "effects_adjust_horizontal_shift",
				"defaultValue": 0.8,
			},
			{
				"key": "effects_adjust_filter",
				"defaultValue": 0.8,
			},
		],
		"layout": "ink",
		"short": 360,
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 7042,
			"sha256":
				"2c46d364d4bb0d4ef74b0151f2e8d60be8b6787e125b28ece5d0d993b6b12692",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"eb6df99dab3c5abb1976e710587e2501",
					"shaderGLES",
					"6d4c2d95a1a0cf0e7fb9454dba4dfaf3.frag",
				],
				"size": 2536,
				"sha256":
					"300be3f7e617eb1f8c3f9e43190695d067ac6900bd0466637847c52b82f82f47",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"164e9eb0c11173405369dfa2e996cbe4",
					"shaderGLES",
					"5b957538ac61e5410d6f51bc4be01fec.frag",
				],
				"size": 9472,
				"sha256":
					"a9c7d59408c55c2f1ef954d9fdabbe04121a9c9ea1c95db5bc2c808065fb319e",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"09df5486f3dad0f47ff9d2d7b9d13a74",
					"shaderGLES",
					"78064fa87702dd5722b4039d5aa12240.frag",
				],
				"size": 1274,
				"sha256":
					"9b9bbccaa1dd7af18a49c8455c1b079dddbf96384bbcb481b14e44f31e813867",
			},
		],
		"images": [
			{
				"segments": ["AmazingFeature", "image", "filter.png"],
				"size": 255702,
				"sha256":
					"8a1a9b6b300482a234205ab2a58bd85c261cda27eb0d5a3672a0d02e74877ba9",
				"width": 512,
				"height": 512,
			},
			{
				"segments": ["AmazingFeature", "image", "colLine.png"],
				"size": 4095,
				"sha256":
					"f04a0d4224530328b84aecaa61d0752ddf72b38f31a917afcc30a3b5cd7c2376",
				"width": 750,
				"height": 3,
			},
			{
				"segments": ["AmazingFeature", "image", "mymask2.png"],
				"size": 102457,
				"sha256":
					"ee7913d1384858b977706a012988ec5f9a269fc8e6a4d093f574d9b5a4d4fc13",
				"width": 1080,
				"height": 864,
			},
			{
				"segments": ["AmazingFeature", "seq", "Untitled", "1.png"],
				"size": 201983,
				"sha256":
					"d0066447a85d68ac8f5ebe34c7b1c5781191ade6ba1719af2f808aebe17dc559",
				"width": 1080,
				"height": 864,
			},
			{
				"segments": ["AmazingFeature", "seq", "Untitled", "2.png"],
				"size": 190814,
				"sha256":
					"71272abb7f1f76858971c5bc83796e8f0fc8bff0825c580c2ee3d99244ceced7",
				"width": 1080,
				"height": 864,
			},
			{
				"segments": ["AmazingFeature", "seq", "Untitled", "3.png"],
				"size": 179425,
				"sha256":
					"5a28aeba0d1137fb86286e39b87db86dd4bf73d106bd51193484a5e9d4044441",
				"width": 1080,
				"height": 864,
			},
			{
				"segments": ["AmazingFeature", "seq", "Untitled", "4.png"],
				"size": 171565,
				"sha256":
					"b274e9711351ff3557a2610c184351be0a30c9340501a46a75e37f1af6b4e8be",
				"width": 1080,
				"height": 864,
			},
			{
				"segments": ["AmazingFeature", "seq", "zm_2", "zm1.png"],
				"size": 133704,
				"sha256":
					"264902b112697f3df248133cf1d9558d4c9e90e68659d0ac742361bb5b37435b",
				"width": 1080,
				"height": 506,
			},
			{
				"segments": ["AmazingFeature", "seq", "zm_2", "zm2.png"],
				"size": 126594,
				"sha256":
					"47c2efb346d9def97234e1999688ab9e88a0531114286f28a7ad468b8764e3c6",
				"width": 1080,
				"height": 506,
			},
			{
				"segments": ["AmazingFeature", "seq", "zm_2", "zm3.png"],
				"size": 119236,
				"sha256":
					"e6563626d313fb6f780318b6c966708d66f95c83bdc5fe25032a4bef1fb9766f",
				"width": 1080,
				"height": 506,
			},
			{
				"segments": ["AmazingFeature", "seq", "zm_2", "zm4.png"],
				"size": 120553,
				"sha256":
					"98fee45532c03029107e1d29800b0fafc0a8067728f401ad5aef3e9316eb336e",
				"width": 1080,
				"height": 506,
			},
		],
	},
	{
		"family": "portrait-effect",
		"kind": "portrait-stroke",
		"effectId": "7405156082974248244",
		"name": "彩色蜡笔描边",
		"resourceId": "7398459331294794259",
		"packageHash": "9b7872b2dee7d5b07a38963c94e27baf",
		"category": "34207",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_color",
		"defaultValue": 0,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0.5,
		"layout": "chalk",
		"short": 128,
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 13199,
			"sha256":
				"2d8c72efeeef6583181e4908ca85bf47c9991f7887ce0efc47559e6a984cd621",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"f259560b302a6de13d094aa6cd78f2df",
					"shaderGLES",
					"20b5ec88e4e2020ae6ded40210a12035.frag",
				],
				"size": 1621,
				"sha256":
					"3d5eca300c5125fdb19dffaad3e9a3f9f8959c1f72711b259ecbeed0a13c1a3e",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"e64b1ee2bbbaa14405ee9e26478e0484",
					"shaderGLES",
					"77d6e6c09bfbeb3fe572d9b0ec5ab76b.frag",
				],
				"size": 2120,
				"sha256":
					"37d3d72fae4d0480d49006c9e73017c888a278d7ebb246bff0baa2f14dc9f0b6",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"cb55574dbdbb58ce60738db272812962",
					"shaderGLES",
					"1807d3d8f928c4e34efb618734006740.frag",
				],
				"size": 2216,
				"sha256":
					"141987ab76ef9d2de630c02b1ce3f00e2c57ef585c811a1019aa305e1188ffc6",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"a9e5ff7f846e91c5f6131e820afb3b12",
					"shaderGLES",
					"aae8b72f1650a10990da507d9a096c65.frag",
				],
				"size": 1262,
				"sha256":
					"df95232bd5064dd29d65fe8514c0871683f48177e588aa625565f3783800473c",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"a9e5ff7f846e91c5f6131e820afb3b12",
					"shaderGLES",
					"aae8b72f1650a10990da507d9a096c65.vert",
				],
				"size": 2167,
				"sha256":
					"aaef61fdef4ae4e7df0f91137dbc75cfd430fd4244dcf3f88e739fbbdc2dc03a",
			},
		],
		"controller": {
			"segments": ["AmazingFeature", "js", "GameController.js"],
			"size": 4259,
			"sha256":
				"ce3d08cf43c8ba4235786aaba463737dc8942a05407a8c914354b007c06895d1",
		},
		"images": [
			{
				"segments": ["AmazingFeature", "image", "shape.png"],
				"size": 81863,
				"sha256":
					"09a9b9dfa8fbc08a6dc99c9d1bc6f406a0fe3f2cabd27e25c01ed08a76ca74ae",
				"width": 328,
				"height": 328,
			},
			{
				"segments": ["AmazingFeature", "image", "grain.png"],
				"size": 105523,
				"sha256":
					"b16e6b42435b1554493402af1280b438f342b3cdee69e0875abe60dcb5f4f905",
				"width": 328,
				"height": 328,
			},
			{
				"segments": ["AmazingFeature", "image", "pattern.png"],
				"size": 2885,
				"sha256":
					"27fab531b670ad757fbfb908fc949e47eb4f322c02ea4819a38318f3b97a575e",
				"width": 750,
				"height": 3,
			},
		],
	},
	{
		"family": "portrait-effect",
		"kind": "portrait-stroke",
		"effectId": "7395461539056143650",
		"name": "我不听",
		"resourceId": "7001058741571293709",
		"packageHash": "29d9c96feff89f1e590678ef7d4d1bb1",
		"category": "31759",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_number",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0.33,
		"extraControls": [{ "key": "effects_adjust_speed", "defaultValue": 0.33 }],
		"layout": "chant",
		"short": 360,
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 6107,
			"sha256":
				"d0391e38c7f292dc430c2069ed991cd67210f116cc5427d8e7d80fda13ba2221",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"5483d22f8068cbe0c33c1c008f52bf3e",
					"shaderGLES",
					"8ad7523726f1a465661aa01d83c637a5.frag",
				],
				"size": 8325,
				"sha256":
					"8b26c07fc680e1f2f62efc57d4636d00eabee969d789ce901a7863b549f9ff15",
			},
		],
		"images": [
			{
				"segments": ["AmazingFeature", "image", "wbut 2.png"],
				"size": 96911,
				"sha256":
					"80927eae80037978999b61e7bcd8eb3ea0b70b4b417630cadb49a7691fc352a8",
				"width": 795,
				"height": 243,
			},
		],
	},
] as const;
