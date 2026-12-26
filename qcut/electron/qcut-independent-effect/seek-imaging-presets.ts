export const SEEK_IMAGING_PRESETS = [
	{
		"family": "seek",
		"kind": "vertical-flash",
		"effectId": "7399492202604285219",
		"name": "竖闪模糊",
		"resourceId": "7291135061494075960",
		"packageHash": "04ddd2139ff9d61e9c6e6766ec7893f1",
		"category": "7728",
		"vip": true,
		"slider": "effects_adjust_intensity",
		"defaultValue": 0.7,
		"secondarySlider": "effects_adjust_luminance",
		"secondaryDefault": 0.6,
		"extraControls": [
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.4,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/7bde90b826a0122d5c738720ac5af8ae/shaderGLES/919406c7ca2c72ae79f31a18b4130fd8.frag",
			"size": 752,
			"sha256":
				"f606a6385609b76cac032981b44ed7a633a506f9ee38156bdcd3dc6e613ae6ee",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/0e18bfa1ce033e212a629fa868832488/shaderGLES/f0b6975b41985dd20db4187a8a74e7e8.frag",
				"size": 1620,
				"sha256":
					"7bb50be4e527993b1cbec4e8c7e0931da1faf0697d3b5b20cf00f7615d3d0fed",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/566d761b58be45fd03d8fd8e80c913c6/shaderGLES/91053258a9171a05dfef4bd4f827789c.frag",
				"size": 853,
				"sha256":
					"b9e9c29000b2acf73c7cb6f362ad6be59e429ba64ce221db5e97f5e3d0a74cb8",
			},
		],
		"textures": [],
		"animation": {
			"file": "AmazingFeature/lua/SeekModeScript.lua",
			"size": 12627,
			"sha256":
				"fdbbf8d73a40591caf7930911f53ff35a107bf34833a633fc093326dd68a16ae",
		},
	},
	{
		"family": "seek",
		"kind": "guided-sharpen",
		"effectId": "7399497357248843043",
		"name": "精细锐化",
		"resourceId": "7250368600911909413",
		"packageHash": "c68a4ca673dc113f5a46d23e53b385ff",
		"category": "7731",
		"vip": false,
		"slider": "effects_adjust_blur",
		"defaultValue": 0.12,
		"secondarySlider": "effects_adjust_sharpen",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_size",
				"defaultValue": 0.08,
			},
			{
				"key": "effects_adjust_range",
				"defaultValue": 1,
			},
			{
				"key": "effects_adjust_filter",
				"defaultValue": 0.7,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/04c063ad41043a4262698a082102a0eb/shaderGLES/feeac5374b1670d3e27f983d322c5927.frag",
			"size": 646,
			"sha256":
				"5ab7b57d55b4c5c4e89d3e00a9f201528faba6930bcda460814e59a4fcce63bd",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/359674fb9db26bf1b321c6ce39eb5b7b/shaderGLES/738ade8c3afa18462d1f0a61677af15a.frag",
				"size": 1003,
				"sha256":
					"975297cc640694831c2534ac338335c43922d8489acf51df54b0e4dec966e57c",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/4a5ce400a1e5954811481f1ab4d36539/shaderGLES/73242bb2d62aa693ace89719511ea646.frag",
				"size": 722,
				"sha256":
					"85469141908bbf1ff76b48dc4973d9f827daa4b00483aed0cf455098c2e32d11",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/5b45983f2e738355f4d78d1f541642fc/shaderGLES/be9c4ed1471f0153e59b53dd64bcc67d.frag",
				"size": 442,
				"sha256":
					"24fa7af60dea5f162977199940d7d39a270b4a0e31524376afbc99381089c30a",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/69cabab1177265626b41e49985ef8c29/shaderGLES/61031af5f17cb941a2120bf20bcb7b74.frag",
				"size": 415,
				"sha256":
					"f2989980d9d8d389c1c9da8c1afb759c0b214a565d9521f2d4a3633686498b1c",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/842785551f6904339789490f426e7272/shaderGLES/1411dbadf24dbdec00ae7abf90c264ce.frag",
				"size": 2627,
				"sha256":
					"31bf42f2f69a038a4570a4d90a007cd5a277d44aac1420d67e566f17aff16429",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/ca1f9178fcc3fe680df9bf243ba7a716/shaderGLES/af61be6a539668d56a6b64abcbeaf475.frag",
				"size": 964,
				"sha256":
					"95a894f1235dce38c045d7973115f49d83bdd8fdbaa3fff868f68baa654cd70c",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/e04b69925d05bec69e76d6d8121b05d9/shaderGLES/2aee45768339678413aa3e55873b2f7b.frag",
				"size": 1268,
				"sha256":
					"e8da84fedb7aaaf222cc998160e405718259b04a592e73be15b13fb7b0bbfb3c",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/f309f125d52b17dcc231d9dfcf95e81b/shaderGLES/c685d56613c9b759a0a99c26f3d412bb.frag",
				"size": 397,
				"sha256":
					"d51c2c01b0870fa1cced186ea8e68e16bff117df38a7d14db74dd36697c8fa12",
			},
		],
		"textures": [
			{
				"name": "filter.png",
				"file": "AmazingFeature/image/filter.png",
				"size": 247943,
				"sha256":
					"bf07eb3e12b8b1bf96b1708aef8bc959b66a47233c8e8e8bc4895324a5f37b91",
				"width": 512,
				"height": 512,
			},
		],
	},
	{
		"family": "seek",
		"kind": "water-ripple",
		"effectId": "7399491212593433890",
		"name": "水滴扩散",
		"resourceId": "7221508316852130362",
		"packageHash": "b65c890c23a7f63b12fec3552b29fd58",
		"category": "39539",
		"vip": true,
		"slider": "effects_adjust_luminance",
		"defaultValue": 1,
		"secondarySlider": "effects_adjust_speed",
		"secondaryDefault": 0.2,
		"extraControls": [
			{
				"key": "effects_adjust_horizontal_shift",
				"defaultValue": 0,
			},
			{
				"key": "effects_adjust_horizontal_chromatic",
				"defaultValue": 1,
			},
			{
				"key": "effects_adjust_distortion",
				"defaultValue": 1,
			},
			{
				"key": "effects_adjust_blur",
				"defaultValue": 0.2,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/351b9c84674ab270309ff7e723f3bce0/shaderGLES/1e27c832a93563dd8baab697ddf1c503.frag",
			"size": 1374,
			"sha256":
				"ad71ce3b5ac6eda1c52dc7d20facffab443e000df308c22b9091259890fa1343",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/4740e3815d646a9338e76b2bb94a0d67/shaderGLES/4dd1ef091cabeb7f16c3feb4fc787890.frag",
				"size": 901,
				"sha256":
					"370b82897312fe05694871c9135b4ff82d1fc3998d1ec48f5fd9a6ae52071018",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/4ad92fc6c0e74da3773d020705b7a2f3/shaderGLES/852e121a923b8a555d880c1c89a0bdce.frag",
				"size": 1371,
				"sha256":
					"a269e53da8f4179463db7c05bc0de8c4aa0687116bd732947598976c298f6bef",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/4b0cb5aa11acad86b2c7836ff2456d43/shaderGLES/eaf418e16377f84f085991c12101f4c8.frag",
				"size": 2026,
				"sha256":
					"a8c87223795dab38c44ed1357fefe23f024063ac3d3dd3c69ac4e3484fd14fe4",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/5a19f27e233ef3add696e0895b6c6b0f/shaderGLES/0af23ac2e75eaf381f428c7a9210fc29.frag",
				"size": 1340,
				"sha256":
					"a49e8c63d40900ec6d62d2cb39e47a2156dc0bf2dd7c595642c3c3a5ef488c36",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/7ab8e193e42d728ea788d36666745873/shaderGLES/3bf5b82ec99ba90b39afaa400b571ed9.frag",
				"size": 1233,
				"sha256":
					"dea6774afe511c7e8e23b7304a4bef017d7370846ec704a37bf6a14f1a24bcfa",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/7e3598646c9f50a434ab52918a3d8ef5/shaderGLES/ad0e3a404e71c2907d9b92fa9bf6474d.frag",
				"size": 2306,
				"sha256":
					"af30bea601c7a632b4096dc193930a5840b4a4d52681957471469833328d957a",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/81c843dbaa3cc58edd5a5a79b49c9ab1/shaderGLES/f8ebdff59e30f702b0a1a036af7023ff.frag",
				"size": 3981,
				"sha256":
					"cea8ac2436171a08e468e4fabf9b9bf5c3fb08dc664d87bb3d5c757101ef0b6e",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/882a0992026966f98787749235272e9c/shaderGLES/5f8840a86422d81bcb1ebb7ee4475420.frag",
				"size": 3471,
				"sha256":
					"bbaf040cb5a670a3024deef40754ecf53e38af4dc234f1e907117be7e69cab33",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/a104b9268cba5acdc3565245e5b481d8/shaderGLES/89f307215058a113ed67e569229a01f5.frag",
				"size": 1523,
				"sha256":
					"94ab8901cee54c0c5c249e284faa8cc0bab1c0786f2a2a00ae9e88bf4610a9a9",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/c95d9c5f58764d18bd8360ad6b84b17b/shaderGLES/2ac54311510fffcb3bc939356909ae0e.frag",
				"size": 1259,
				"sha256":
					"346f0156f83e11109477d11dd4eb46a9071988098856ff730faacf8a0914279c",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/d06d49cca5339a7f3ed0e840b72ecfcf/shaderGLES/2fbb2b977b423e80151c617be05f3479.frag",
				"size": 1518,
				"sha256":
					"d56acb0a9f3ad2fc17a81c59987bbfc216e9e751a4918d35a8140d049d558aab",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/d6f6881dddc05632db2ef832f986f352/shaderGLES/58889c257a5a0f17f2e02a458281596a.frag",
				"size": 651,
				"sha256":
					"f41915f3c2936111cc265fa8bcf955fa349bf4078e6f21d70646784ca93769d4",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/da02f6187abb5389f22fe9ba4d4dbd55/shaderGLES/ad3408ed11d8283c172b2ffc19a064a1.frag",
				"size": 936,
				"sha256":
					"e2d6818860fc798a61cd590d085a8c49dc52a4e57d0bbc6f4849c3e11fe7d968",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/ea56ff86684a3566ba325cc3b6de6f08/shaderGLES/fd0cb619178c3359a124ab5020919215.frag",
				"size": 710,
				"sha256":
					"b960667ce63f4f5c900477d21f17a9020bb64981110d166922acf48e43b04cc4",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/eb51489e63de6003e8a33fccee1d964d/shaderGLES/0f77efe6f9f1b4653058fec7e99d129e.frag",
				"size": 221,
				"sha256":
					"d7c31e08b595566ad99941e58272be683e82ed9d6a1987f559360870da498710",
			},
		],
		"textures": [
			{
				"name": "filter.png",
				"file": "AmazingFeature/image/filter.png",
				"size": 2803,
				"sha256":
					"e238fe7eb726fe0f638d7da538ae0791d79a981eb3b0dda53f0c7dde7f26e3f5",
				"width": 512,
				"height": 512,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/SeekModeScript.lua",
			"size": 13658,
			"sha256":
				"eb91a916126f00b890c77cf607b18b2d2f4bbca59508ca45102e36c7861f9bb2",
		},
	},
	{
		"family": "seek",
		"kind": "water-swirl",
		"effectId": "7399495762587012352",
		"name": "水波模糊",
		"resourceId": "7047088638932292127",
		"packageHash": "bd60b2a8317f6ae30c4ffa5bd8078d47",
		"category": "39539",
		"vip": true,
		"slider": "effects_adjust_horizontal_chromatic",
		"defaultValue": 0.7,
		"secondarySlider": "effects_adjust_distortion",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.6,
			},
			{
				"key": "effects_adjust_size",
				"defaultValue": 0.6,
			},
			{
				"key": "effects_adjust_blur",
				"defaultValue": 0.6,
			},
			{
				"key": "effects_adjust_filter",
				"defaultValue": 0.6,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/097e7b34399bec0f98cc2f0476ef0418/shaderGLES/a45697917164ddd021eeea5b6298241d.frag",
			"size": 2715,
			"sha256":
				"afec7597f8987108923c8779b3aa8c31b56e03b13fe003c602a1b5c7ac3e8090",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/0ee5431f76b28e36620fac6b733d3626/shaderGLES/f29a650c7dc2abcd9d965c27f52cc296.frag",
				"size": 4047,
				"sha256":
					"cd27a3548e6b9a799ea0560a7cf825508386be6c6bdda7b750d92e57345fa0ad",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/1a8a002d5fe34e93f317691685e498fb/shaderGLES/fb3173d5160bd769c713843a7e4169fa.frag",
				"size": 1628,
				"sha256":
					"02c6e47097b198d4a3980e5ea8917c684f2c474d30b7d2a7365e5969a3b27b07",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/2328316b6a047dfe53c91cf846065841/shaderGLES/89def5bef8b036a354e38609377f66ea.frag",
				"size": 944,
				"sha256":
					"a1d3853da1e8a1620e13303435ece5dc23658077195aa9aee474cdfcdcde101d",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/2fd34d8818e468066f87bc015edee444/shaderGLES/8ea8f1442a2d0773e678fa3d96469293.frag",
				"size": 4085,
				"sha256":
					"562ecbec6837e2554e5c96f56a666a0b245e89111a614d6ad5dba7c175ac3489",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/4934e9e3647c8f4d41b16e21182c23f5/shaderGLES/aee3b2ce31fc53c5aa6fed7701c89cf8.frag",
				"size": 3947,
				"sha256":
					"107f8a5583d39ed175debb20e0e889bf3c13a7f066017e1efe5576102b050467",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/6ea8f56a55f3c018f6ad12c2a04e1c80/shaderGLES/dfc7de489b51f137fc0440b68edc4245.frag",
				"size": 4074,
				"sha256":
					"605260bd5ee8a4c99a7f41c09a1f994f3c7e86532b6c25d804e357ae1611e932",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/7b385182f62a44eeacbf0a326fcc522f/shaderGLES/d6c9418c5a5825d3c1fb045df02c4631.frag",
				"size": 3554,
				"sha256":
					"49dece516f98e290d2c635097e47e2f310911ae21a1fa1025b1ddd08c53612cc",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/b5dadee1f27f5c614a0bca991e59adc7/shaderGLES/9ebfcf0cbe6f029077b2001233d5c3a2.frag",
				"size": 943,
				"sha256":
					"1c8060219f17674d1535f7489aa9e8757fba5d68cb61046bf8f584e33622e457",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/be8e103bc6299651f40818176a9d597a/shaderGLES/f9bddbf0181449a11b84bf23594024fe.frag",
				"size": 977,
				"sha256":
					"716de8a3a0a1a65602f81e4e0fb0f770d2bb3c373ec3043d64fa38a3ba49505a",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/e922e0ada3d7092308d7735b8d39e8be/shaderGLES/468a875e2ae9db66004d0520ff21b020.frag",
				"size": 1643,
				"sha256":
					"7bac67cd1222ca9716067305df621e069020c8497c0449d4729c80cec5419489",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/fb2cce8270bb1ca6198383120718a507/shaderGLES/ac544ca380b658864066eca801a4745f.frag",
				"size": 1777,
				"sha256":
					"e67d69b755ac74b215b00ebed2f00a681804a610159ccdfb724ed24228bd822c",
			},
		],
		"textures": [
			{
				"name": "qqqq.png",
				"file": "AmazingFeature/image/qqqq.png",
				"size": 636172,
				"sha256":
					"815f69adb9de7e570f62245996e6ccbbb5501795f257eb44215dccc5581c4cf0",
				"width": 540,
				"height": 720,
			},
			{
				"name": "darkFilter.png",
				"file": "AmazingFeature/image/darkFilter.png",
				"size": 742860,
				"sha256":
					"39790f17e7ac0efb895e6986b31709a77ee46e77c7b4416277e8098f9eb00c0c",
				"width": 960,
				"height": 960,
			},
			{
				"name": "oriFilter.png",
				"file": "AmazingFeature/image/oriFilter.png",
				"size": 233837,
				"sha256":
					"213e4760147a371bed9196ac4562b78ef2618cf7bfe765f64b849bb76986d962",
				"width": 512,
				"height": 512,
			},
			{
				"name": "colFilter.jpeg",
				"jpegTable": "numeric",
				"width": 770,
				"height": 770,
				"file": "AmazingFeature/image/colFilter.jpeg",
				"size": 230978,
				"sha256":
					"b42be85f4193f98d598188928899bb31feeaf5cbe7cbb0067b60c675a0e1f798",
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/SeekModeScript.lua",
			"size": 32179,
			"sha256":
				"abf5de6039e33456c8dee98f846cd3cf6f9e1c94a003f32fe72be57c08b974ae",
		},
	},
	{
		"family": "seek",
		"kind": "spirit-echo",
		"effectId": "7399492767799348532",
		"name": "灵魂出窍 II",
		"resourceId": "7299377358283215398",
		"packageHash": "ff4bfbb80447b2e2c4a05289ac64eed8",
		"category": "7730",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.6,
		"extraControls": [
			{
				"key": "effects_adjust_luminance",
				"defaultValue": 0.6,
			},
			{
				"key": "effects_adjust_distortion",
				"defaultValue": 0.6,
			},
			{
				"key": "effects_adjust_background_animation",
				"defaultValue": 0.85,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/45e5cef12224171718313e93141aaa75/shaderGLES/cf98ca5fd17d97b7d5c524c17bd18466.frag",
			"size": 3338,
			"sha256":
				"75d58139de4646a23fc266fe63a38cf11cce094250f57bb64e3d105e882a172e",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/735fc75da9fd83f549a8777b62cff6c3/shaderGLES/78250e9b5d5cc832d49927687da5086e.frag",
				"size": 3526,
				"sha256":
					"daf0b962c3b93e3dee5e00b5d6c66a8ff6b557b74683718d68b99bd995ed3d97",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/8865fe3460577ca3428c6561c0b99ef7/shaderGLES/9a38693c15c17da6b115f893934f6d2d.frag",
				"size": 853,
				"sha256":
					"b9e9c29000b2acf73c7cb6f362ad6be59e429ba64ce221db5e97f5e3d0a74cb8",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/ad56d27fba21e58af4bc252bd58e9d56/shaderGLES/310a9e9e46ba95698120676ec3296752.frag",
				"size": 13246,
				"sha256":
					"06268fc4f3ce965550f6ee985bed44b79d2c40fb88cb5c5432c208863a899fd7",
			},
		],
		"textures": [],
		"animation": {
			"file": "AmazingFeature/lua/SeekModeScript.lua",
			"size": 52943,
			"sha256":
				"96fdb02bbbae8ebc63aabbd4508f523fd9148730acb70cd62e872bacbc38adb4",
		},
	},
	{
		"family": "seek",
		"kind": "corner-zoom",
		"effectId": "7399494734030359808",
		"name": "扭曲变焦",
		"resourceId": "7299392770534281765",
		"packageHash": "76492abc2d1e501cc370e167f5a5169a",
		"category": "7728",
		"vip": true,
		"defaultDurationMs": 3000,
		"slider": "effects_adjust_intensity",
		"defaultValue": 1,
		"secondarySlider": "effects_adjust_distortion",
		"secondaryDefault": 1,
		"extraControls": [
			{
				"key": "effects_adjust_blur",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_horizontal_shift",
				"defaultValue": 0.2,
			},
			{
				"key": "effects_adjust_vertical_shift",
				"defaultValue": 0,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/AEData.lua",
			"size": 1725,
			"sha256":
				"e8f77dcd4d4425123a2b8dd370e4103f0fc177ed368d75a5c5ed10a23698728b",
		},
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/54b8915482c4a7f9f30b5c5be0ac0f4d/shaderGLES/f7d5236dc721e44054cf5549104f0813.frag",
			"size": 2406,
			"sha256":
				"24563850768b625a12b802d1a48e87759d265d50306f82aed64e7984cfb9c854",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/263a0887b3dd92564198f94a2323b72a/shaderGLES/3d38cf699193091a5e44455852c3d0a1.frag",
				"size": 828,
				"sha256":
					"c79adcc9ed1116d4ff4ce1306a498ade5d41f5dab63779d6ea24de31194f60c6",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/9bcd582273b2b11f0c0dd6996a410a02/shaderGLES/d437363129455a08ba698aaa000f8368.frag",
				"size": 1476,
				"sha256":
					"7c20eecc563f86cef369bc83cb0b7c59cae1171f079e995e725d1dc2d99bb904",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/2db498ad8c73f264e660dbe5b14dee34/shaderGLES/3d179a5c154734bf823c8e66437b5662.frag",
				"size": 1767,
				"sha256":
					"5d85f0aa064d3f918b91bf8bb2c39f60ac2a0375ad144ac35a78b4eb5bc9cb21",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/f2a04745f739b6e31ec445e9639120d7/shaderGLES/63f32be9043b2087b03126006470068e.frag",
				"size": 1767,
				"sha256":
					"5d85f0aa064d3f918b91bf8bb2c39f60ac2a0375ad144ac35a78b4eb5bc9cb21",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/4fa93e16e8f40f9e7e739eba342266c3/shaderGLES/a85b8243b4283ac9bfa11d47c95d92e8.frag",
				"size": 767,
				"sha256":
					"49951c80ab75be02f721466cf245ee7c321b783965726e1b7fa0719e322effbd",
			},
		],
		"textures": [],
	},
] as const;
