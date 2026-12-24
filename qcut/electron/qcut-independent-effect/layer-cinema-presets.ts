export const LAYER_CINEMA_PRESETS = [
	{
		"family": "seek",
		"kind": "film-matte",
		"effectId": "7538784904377650456",
		"name": "电影氛围",
		"resourceId": "7538784904377650456",
		"packageHash": "4ad0fcdeb4f9eccdb53c5d69ce95f623",
		"category": "7729",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_luminance",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_filter",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_noise",
				"defaultValue": 0.6,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiSaturation/xshader/shaderLib/shaderGLES/e2647663d9a4d2e4272be5df1b56c8c3.frag",
			"size": 606,
			"sha256":
				"774ebaf8b2b3191ee66deda1fa3824d51f95eb1579727b25d8f42cd36c7321d1",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiBrightness/xshader/shaderLib/shaderGLES/e787ef5473113ce6d76b810cb801dfea.frag",
				"size": 743,
				"sha256":
					"94d8e0cf2eb5402b62e26ff493e11f9f610511d38aa9d9401b672805ce32a2bf",
			},
			{
				"file":
					"AmazingFeature/effects/LumiLvFilter/xshader/shaderLib/shaderGLES/74da74d35af722ec262a6780de7a132b.frag",
				"size": 1535,
				"sha256":
					"bfdbdc49e7801619e1c637304076bfdcc222a951f9b0a391089dd2536d794846",
			},
			{
				"file":
					"AmazingFeature/effects/LumiSoftGlow/xshader/shaderLib/shaderGLES/b7dd94c79e88030e9e7a71fc42b92d17.frag",
				"size": 3017,
				"sha256":
					"25dd62452063b1724f8c066f24de03feebef82f7c5ef1d49e3c129fa48e799eb",
			},
			{
				"file":
					"AmazingFeature/effects/LumiSoftGlow/xshader/shaderLib/shaderGLES/0c8060323b87d6925c803844c07aa00c.frag",
				"size": 1346,
				"sha256":
					"56030a38f6dfe5cb1af158aaf2c407a8563da7fad3c16ed7ec5bd9ece2426c00",
			},
			{
				"file":
					"AmazingFeature/effects/LumiSoftGlow/xshader/shaderLib/shaderGLES/90bd4522df84fe599ccf0f28bf33c613.frag",
				"size": 1499,
				"sha256":
					"a728d86ad82788903bfcd915bb2f1475f8468e8b3bef5f18541f7e00a3b3af4f",
			},
			{
				"file":
					"AmazingFeature/effects/LumiSoftGlow/xshader/shaderLib/shaderGLES/2330c4862f21d11128f50efd5c826885.frag",
				"size": 881,
				"sha256":
					"5f41893d1138b247aa1d56da712debdb3700a4fe1a325df5fba385b241b63336",
			},
			{
				"file":
					"AmazingFeature/effects/LumiGrain/xshader/shaderLib/shaderGLES/0d3fc0dcc16db2811be4a42932edc626.frag",
				"size": 9648,
				"sha256":
					"f826b5b534034a8349d93ab9619970518958631687b7d63d4808cb69f7a3d4a9",
			},
		],
		"textures": [
			{
				"name": "lvjingsucai.png",
				"file": "AmazingFeature/resource/images/lvjingsucai.png",
				"size": 216846,
				"sha256":
					"e43d1913f578da4d4bf8d0018f4880e33ec18b1b7c0b2aceaef460d76574ce5d",
				"width": 512,
				"height": 512,
			},
			{
				"name": "juxing.png",
				"file": "AmazingFeature/resource/images/juxing.png",
				"size": 4320,
				"sha256":
					"abb458bcf8f74545168269bff1b0766029b493c625cb618ec1971b29ee940e39",
				"width": 512,
				"height": 512,
			},
			{
				"name": "juxingxia.png",
				"file": "AmazingFeature/resource/images/juxingxia.png",
				"size": 4323,
				"sha256":
					"3bd0681df747619739cf947bcce44185427e1f8dd5b120f26135e33bd0084e6d",
				"width": 512,
				"height": 512,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 28726,
			"sha256":
				"941707a0a45306ada990f6004d240853c7d6bc790c985b412d6e84af9374353c",
		},
		"streams": [
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/mengban",
						"prefix": "mengban_",
						"frames": 92,
						"width": 512,
						"height": 512,
						"size": 208837,
						"sha256":
							"d106283cf1d369632b96b299cbdc4ad79b4bd592276ee79e694f3a1403259157",
						"digits": 5,
					},
				],
			},
		],
	},
] as const;
