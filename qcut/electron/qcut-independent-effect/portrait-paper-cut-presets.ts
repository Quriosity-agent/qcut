export const PORTRAIT_PAPER_CUT = [
	{
		"family": "portrait-effect",
		"kind": "portrait-lumi",
		"effectId": "7551306929189195033",
		"name": "描边填色",
		"resourceId": "7551306929189195033",
		"packageHash": "9a5699f1edcb64f12ff7986037930f80",
		"category": "39654",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0.5,
		"script": {
			"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiExportData.lua"],
			"size": 49841,
			"sha256":
				"f499237dfd2dcfcfe122ef819540630d3c04dfe707737266eb61575dcd9211fb",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiAnimSeqLoadAndCrop",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"eade43c2f1bac03288c074b3071433fe.frag",
				],
				"size": 3669,
				"sha256":
					"cad2966ff735e42a7a8216d079ed833dd1f40764b1a19f39e2a711f038209109",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiMatting",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"b7f678c077cbaa20d133605093bac99a.frag",
				],
				"size": 2533,
				"sha256":
					"f101c351cd85688f24ad03b87a17b3e7f824bc60c8e610e149ed5996c52a218d",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiSimpleChoker",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"6076aa1ab7a9d762b3089c8dc91b50ab.frag",
				],
				"size": 644,
				"sha256":
					"ae59b72b8745d53f1367ca50dfe20b40d8e22543729652ea445924c51d0f1d1e",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiSimpleChoker",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"0c8fb49d572435f42ad0954b53d12a5d.frag",
				],
				"size": 1928,
				"sha256":
					"ae09901f5d96bdc73d898f0a63dcf3e62e61e55f38e547f3b436c21a9abe7927",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiSimpleChoker",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"b36088d8240f4ed7545e3fc531fc7d09.frag",
				],
				"size": 528,
				"sha256":
					"e5e8cccf6c366cf1f8212ef6d84865be21cd08089cdd7a3f7e479c199321fa55",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiRoughEdge",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"d394df04c89e675fdfe146b34dddcf1f.frag",
				],
				"size": 2019,
				"sha256":
					"3867fadb5f3d53882b7df0129ec6f8827267ddc89bc6e732af25a97d24917611",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiRoughEdge",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"c02eb4adbfb68af021e27a083364184e.frag",
				],
				"size": 2019,
				"sha256":
					"60c0d4d212f65f290cc690512158fe73eb4b9354234576bfd4984a8fc5199072",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiRoughEdge",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"2ef3cf45ad47a5b3df4efd237c995c58.frag",
				],
				"size": 6484,
				"sha256":
					"c2e210b44422b03b69e258b4e9776c352658dc995802af82a8d4452594f78d71",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiFill",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"d1bebb0dbe4f9d4ad345f03a2ffd3029.frag",
				],
				"size": 2154,
				"sha256":
					"edb2d23aa4c56b38a3579179e140314a73355c54def680e40f85561267c46af2",
			},
		],
		"images": [
			{
				"segments": ["AmazingFeature", "resource", "images", "mengban_001.png"],
				"size": 8173,
				"sha256":
					"95446f12fc5216fb647413962228050835bb4750f8a03e4c29eecf7f8e0bdeba",
				"width": 512,
				"height": 512,
			},
			{
				"segments": ["AmazingFeature", "resource", "images", "sizhi_001.png"],
				"size": 29139,
				"sha256":
					"2f0a228113ca310565dc63a7330d27824e6bd91b3348b5c8f8c1fd60d13bd3fe",
				"width": 512,
				"height": 512,
			},
			{
				"segments": [
					"AmazingFeature",
					"resource",
					"images",
					"huangsizhi_001.png",
				],
				"size": 15525,
				"sha256":
					"2afc98cbbefa8c6d1df2714301fdfb524d9b6efc3760b8f835d1128ab69ce113",
				"width": 512,
				"height": 512,
			},
			{
				"segments": ["AmazingFeature", "resource", "images", "mengban003.png"],
				"size": 9604,
				"sha256":
					"04e95137d88d5ee64a16073ef5a80472507360404ae213c52c043a41791deaea",
				"width": 512,
				"height": 512,
			},
			{
				"segments": ["AmazingFeature", "resource", "images", "sizhi_003.png"],
				"size": 31918,
				"sha256":
					"158ee58fa39d39076ae89fc297423a0cef0153ba9dd78dc6be1ee43dd514ac61",
				"width": 512,
				"height": 512,
			},
			{
				"segments": [
					"AmazingFeature",
					"resource",
					"images",
					"huangsizhi_003.png",
				],
				"size": 15212,
				"sha256":
					"f153df61f1f5c4752776de5147d504aacbd409fba647857cd085e736884a6e21",
				"width": 512,
				"height": 512,
			},
			{
				"segments": [
					"AmazingFeature",
					"resource",
					"images",
					"sucaimengban001-916.png",
				],
				"size": 3030,
				"sha256":
					"401f674e5a4a04bb7f2eca89c5b2fe2f27ba9262c1ec31651cbce817ca055f13",
				"width": 512,
				"height": 512,
			},
			{
				"segments": [
					"AmazingFeature",
					"resource",
					"images",
					"sucaisizhi001-916.png",
				],
				"size": 11743,
				"sha256":
					"0efb1602cc7cf94391d4a24a709e964b48327f5daf7bc12fd39f07a027b10f4c",
				"width": 512,
				"height": 512,
			},
			{
				"segments": [
					"AmazingFeature",
					"resource",
					"images",
					"huangsizhi001-916.png",
				],
				"size": 13390,
				"sha256":
					"b7ff6ea90e55f44daa01067a1b2dd2b6d7d3c762588bfbb2c7bd73a1b3e353f8",
				"width": 512,
				"height": 512,
			},
			{
				"segments": [
					"AmazingFeature",
					"resource",
					"images",
					"sucaimengban003-619.png",
				],
				"size": 3333,
				"sha256":
					"1c2d04dc0eb7ec4149dadb0603f32f75a14fba9aeb31efa7464a79c899b8a4fa",
				"width": 512,
				"height": 512,
			},
			{
				"segments": [
					"AmazingFeature",
					"resource",
					"images",
					"sucaisizhi003-619.png",
				],
				"size": 10717,
				"sha256":
					"b662e0f6945fc537ebd1d9e9b41ca90610dbaff8d219d4fd6de5a4b7fe13e561",
				"width": 512,
				"height": 512,
			},
			{
				"segments": [
					"AmazingFeature",
					"resource",
					"images",
					"huangsizhi003-619.png",
				],
				"size": 12863,
				"sha256":
					"57eafc86d5c0464537468a4de509f730c6099bf089dc9a3f5a10cd44d2d7ac42",
				"width": 512,
				"height": 512,
			},
			{
				"segments": [
					"AmazingFeature",
					"resource",
					"images",
					"sucaimengban001-169-.png",
				],
				"size": 2416,
				"sha256":
					"53761e4e2e6799940fda83c1fdff83a23342164beb7b795477938c19efb25b0d",
				"width": 512,
				"height": 512,
			},
			{
				"segments": [
					"AmazingFeature",
					"resource",
					"images",
					"sucaisizhi001-169.png",
				],
				"size": 9557,
				"sha256":
					"7f15766b5a23a025eff4d455267efbb6a9af165f66fe4d813941262ca53ab62e",
				"width": 512,
				"height": 512,
			},
			{
				"segments": [
					"AmazingFeature",
					"resource",
					"images",
					"huangsizhi001-169.png",
				],
				"size": 11761,
				"sha256":
					"8fd4a2eff89ae9bf33dc4242c7bf6b43f5bc213d33024e02fc2865925777d12b",
				"width": 512,
				"height": 512,
			},
			{
				"segments": [
					"AmazingFeature",
					"resource",
					"images",
					"sucaimengban003-169.png",
				],
				"size": 2614,
				"sha256":
					"7f37362ad057394f81d97929d515f3eb9940411fbfcc1ef8330a312b9b109190",
				"width": 512,
				"height": 512,
			},
			{
				"segments": [
					"AmazingFeature",
					"resource",
					"images",
					"sucaisizhi003-169.png",
				],
				"size": 10530,
				"sha256":
					"15efe185477cbe0b0899494a92dc0de9a4dc4bde8e56867971dafa52181d07eb",
				"width": 512,
				"height": 512,
			},
			{
				"segments": [
					"AmazingFeature",
					"resource",
					"images",
					"huangsizhi003-169.png",
				],
				"size": 13165,
				"sha256":
					"da90cd2dd50b7610ad167739ef746608280e131ce113f87c0c8491c167acca2c",
				"width": 512,
				"height": 512,
			},
			{
				"segments": [
					"AmazingFeature",
					"resource",
					"images",
					"sucaimengban001-34.png",
				],
				"size": 3611,
				"sha256":
					"87fe9ee6c144f4e04acac81c51defff8be53b4e80e8895fc47c9c4ef30c0bc17",
				"width": 512,
				"height": 512,
			},
			{
				"segments": [
					"AmazingFeature",
					"resource",
					"images",
					"sucaisizhi001-34.png",
				],
				"size": 11685,
				"sha256":
					"e9ac7db11333b2db0b208ffc4ad02d9ca43c6563dd84c4d6e73588a95edec443",
				"width": 512,
				"height": 512,
			},
			{
				"segments": [
					"AmazingFeature",
					"resource",
					"images",
					"huangsizhi001-34.png",
				],
				"size": 14543,
				"sha256":
					"fbbd1c3270403e0aa07c4244f70a5392798369f04a7ea748ec1a9ff50d47d5b6",
				"width": 512,
				"height": 512,
			},
			{
				"segments": [
					"AmazingFeature",
					"resource",
					"images",
					"sucaimengban003-34.png",
				],
				"size": 3886,
				"sha256":
					"832b590450a984db4eb41bba3db7b304fc702cdc91b5c92c1884a7978920db89",
				"width": 512,
				"height": 512,
			},
			{
				"segments": [
					"AmazingFeature",
					"resource",
					"images",
					"sucaisizhi003-34.png",
				],
				"size": 12471,
				"sha256":
					"353f94011613d8744aa0334c945d94c8e6c6edcc5600613886217f0885ad0c93",
				"width": 512,
				"height": 512,
			},
			{
				"segments": [
					"AmazingFeature",
					"resource",
					"images",
					"huangsizhi003-34.png",
				],
				"size": 15468,
				"sha256":
					"e91cd36be0de6d6723820fbd2a95a936687692153a770c0e5c837759bfd1846d",
				"width": 512,
				"height": 512,
			},
			{
				"segments": [
					"AmazingFeature",
					"resource",
					"images",
					"sucaimengban001-43.png",
				],
				"size": 2787,
				"sha256":
					"66418ebe46ba2ea0b4a55b5a18092c0e6710e0c16f7ae0346431b119e13b500e",
				"width": 512,
				"height": 512,
			},
			{
				"segments": [
					"AmazingFeature",
					"resource",
					"images",
					"sucaisizhi001-43.png",
				],
				"size": 11229,
				"sha256":
					"a405df306fa1301a7208b26cb4e250735c07135016f786653e8859872d0718d4",
				"width": 512,
				"height": 512,
			},
			{
				"segments": [
					"AmazingFeature",
					"resource",
					"images",
					"huangsizhi001-43.png",
				],
				"size": 14057,
				"sha256":
					"4ee9d2c2f3d377f64cd7b85dbd2a5a791b28513b38c15297cbbc566125c8d088",
				"width": 512,
				"height": 512,
			},
			{
				"segments": [
					"AmazingFeature",
					"resource",
					"images",
					"sucaimengban003-43.png",
				],
				"size": 2819,
				"sha256":
					"6c1f7b54ccd1159effbe0e9928f27e8c9bd2fa33645f4a1aec23d5bedd577368",
				"width": 512,
				"height": 512,
			},
			{
				"segments": [
					"AmazingFeature",
					"resource",
					"images",
					"sucaisizhi003-43.png",
				],
				"size": 11930,
				"sha256":
					"26634461bb3515a3d31ce8d527fc4ea2d40da0964099634fb8ba7ed0892e3146",
				"width": 512,
				"height": 512,
			},
			{
				"segments": [
					"AmazingFeature",
					"resource",
					"images",
					"huangsizhi003-43.png",
				],
				"size": 14928,
				"sha256":
					"d7f7edf8a76dcd0d1f9bbd19d51739bd2aa47d557f5c9d17adc9178da1e3e95d",
				"width": 512,
				"height": 512,
			},
		],
		"layout": "paper-cut",
		"clips": [],
		"streams": [
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/mengban",
						"prefix": "mengban_",
						"startIndex": 0,
						"digits": 5,
						"frames": 15,
						"width": 512,
						"height": 512,
						"size": 5481,
						"sha256":
							"a06e46fb05a21e835b1973a308b4506726ad040eecb759dd30a269b636f05f69",
					},
				],
				"paletteAlpha": true,
			},
		],
	},
] as const;
