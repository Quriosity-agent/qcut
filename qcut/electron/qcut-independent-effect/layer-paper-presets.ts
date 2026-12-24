export const LAYER_PAPER_PRESETS = [
	{
		"family": "seek",
		"kind": "paper-drift",
		"effectId": "7623727998168239422",
		"name": "纸张飘动",
		"resourceId": "7623727998168239422",
		"packageHash": "7963c3921446567fd49dce326aef28fe",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiPageTurn/shaderLib/shaderGLES/9777e7321ac2ec20ae1a00760883649e.frag",
			"size": 5681,
			"sha256":
				"87f44fd4cd8aec435aa5c9d3635afdce83b2e2d02e4980e36b0f1f772c863be8",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiDropShadow/xshader/shaderLib/shaderGLES/3a4c2ecfda72b27056295ae5f67c3d57.frag",
				"size": 828,
				"sha256":
					"e1b46384bcc0870ff00b261befdaddcb4d327d8f853aef6811d7d1f8e29e75a0",
			},
			{
				"file":
					"AmazingFeature/effects/LumiDropShadow/xshader/shaderLib/shaderGLES/0359cd355f216772ea59de935179c22b.frag",
				"size": 1907,
				"sha256":
					"683afd6c86d1631b74f7dee2e21a060ee2ad60e2f7ff8b12110d86167b3c852e",
			},
			{
				"file":
					"AmazingFeature/effects/LumiDropShadow/xshader/shaderLib/shaderGLES/cd574ffebb75f6bda1fc53d91bb6b9c5.frag",
				"size": 1507,
				"sha256":
					"4e15483188c56b02c50b1352c4a9fc0af69d6da5458fddb93a9a73da8f7007c7",
			},
			{
				"file":
					"AmazingFeature/effects/LumiFXAA/xshader/shaderLib/shaderGLES/376d1e43ef10ad0cb092fe7e5d9e6b98.frag",
				"size": 9671,
				"sha256":
					"d97459c7aeaf6ca5e737ebe9ce69b7e98fc3293e753000e12482036dd2e10126",
			},
			{
				"file":
					"AmazingFeature/effects/LumiAnimSeqLoadAndCrop/xshader/shaderLib/shaderGLES/eade43c2f1bac03288c074b3071433fe.frag",
				"size": 3669,
				"sha256":
					"cad2966ff735e42a7a8216d079ed833dd1f40764b1a19f39e2a711f038209109",
			},
		],
		"textures": [
			{
				"name": "bai04.png",
				"file": "AmazingFeature/resource/images/bai04.png",
				"size": 4919,
				"sha256":
					"70c0f837b666327dddadf8b43ef472f92f7582ac9e9e83b0cc586c2de09c9576",
				"width": 1280,
				"height": 720,
			},
			{
				"name": "bai07.png",
				"file": "AmazingFeature/resource/images/bai07.png",
				"size": 5378,
				"sha256":
					"beea0c347d9e4d898a45a1c5f87c66cc8d4c12acac19b691f29fe04292d49a7b",
				"width": 1280,
				"height": 720,
			},
			{
				"name": "bai01.png",
				"file": "AmazingFeature/resource/images/bai01.png",
				"size": 4632,
				"sha256":
					"7d7a0707ed541b59690366407a92600f4d3dee42d16ca78cd57c4d74dd3368ce",
				"width": 1280,
				"height": 720,
			},
			{
				"name": "defaultMask.png",
				"file": "AmazingFeature/effects/LumiDropShadow/image/defaultMask.png",
				"size": 2879,
				"sha256":
					"5c612000f9a22c4ae5a297121ff1205e8ff6696c361ae5bdf6a4a0e6da8be6ea",
				"width": 64,
				"height": 64,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 26550,
			"sha256":
				"2d39e589b6a03bb882322ae9f0b84355f3bdafe387f6ee1952ee1b595be807eb",
		},
	},
] as const;
