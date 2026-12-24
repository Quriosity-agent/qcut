export const LAYER_INSTANT_PRESETS = [
	{
		"family": "seek",
		"kind": "instant-exposure",
		"effectId": "7509893357326617880",
		"name": "撕拉片拍摄",
		"resourceId": "7509893357326617880",
		"packageHash": "f6974630087b3102638bb98660b6391d",
		"category": "7735",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_filter",
				"defaultValue": 0.5,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiVignette/xshader/shaderLib/shaderGLES/8d61270c6971f6c34fee40bbc22715eb.frag",
			"size": 4965,
			"sha256":
				"c76f19765287b8b7ea4ccde784a6e666679d05dbd1e3a5e32abeb98de9a195ef",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiGrain/xshader/shaderLib/shaderGLES/0d3fc0dcc16db2811be4a42932edc626.frag",
				"size": 9648,
				"sha256":
					"f826b5b534034a8349d93ab9619970518958631687b7d63d4808cb69f7a3d4a9",
			},
			{
				"file":
					"AmazingFeature/effects/LumiBokehBlurDeprecated/xshader/shaderLib/shaderGLES/e59110e6ddde61cf6155d558258ba1be.frag",
				"size": 1295,
				"sha256":
					"d891b08ddd1fa844f83dcaa4a831f8c277ba1ba2e3cfe31e0e410372311ccc33",
			},
			{
				"file":
					"AmazingFeature/effects/LumiBokehBlurDeprecated/xshader/shaderLib/shaderGLES/19a1f32b0e9dc0a9b2bb21c7d904b4d2.frag",
				"size": 1295,
				"sha256":
					"6095d5f562b5ae31d912b9ac911871e52e885009e312f0fd918bc4ac87a0803c",
			},
			{
				"file":
					"AmazingFeature/effects/LumiBokehBlurDeprecated/xshader/shaderLib/shaderGLES/868e1e61a1297466576af58f026175ed.frag",
				"size": 3015,
				"sha256":
					"ec980e2a4f26035d313b0503981ed35e18732a35bd2bb78a4c033b1149a7691a",
			},
			{
				"file":
					"AmazingFeature/effects/LumiBokehBlurDeprecated/xshader/shaderLib/shaderGLES/103fe4fa2cd41b88b7928e3c1e99a21c.frag",
				"size": 171,
				"sha256":
					"1e8215c1e197daa5b1dfbee6c8c3a258a927a98a038a8fe47ed8d7a26b6ebbd7",
			},
			{
				"file":
					"AmazingFeature/effects/LumiLinearWipe/xshader/shaderLib/shaderGLES/31519c54e18c74f8dc7d3ec06155b936.frag",
				"size": 802,
				"sha256":
					"17e4d1dee9aca657a9440f72ad433b4d772d6e34a32072bc0adb80bf186c156f",
			},
			{
				"file":
					"AmazingFeature/effects/LumiSaturation/xshader/shaderLib/shaderGLES/e2647663d9a4d2e4272be5df1b56c8c3.frag",
				"size": 606,
				"sha256":
					"774ebaf8b2b3191ee66deda1fa3824d51f95eb1579727b25d8f42cd36c7321d1",
			},
			{
				"file":
					"AmazingFeature/effects/LumiAdjust/xshader/shaderLib/shaderGLES/097b1ebc86da2f9e7afacb26cac86820.frag",
				"size": 4754,
				"sha256":
					"81308e9c362b5dda16dce6324a728dc2326d9fb9d573cf07ebd1e6126af69f82",
			},
			{
				"file":
					"AmazingFeature/effects/LumiAdjust/xshader/shaderLib/shaderGLES/f8dd02d6107ffdf32c4bc91096db77ea.frag",
				"size": 2861,
				"sha256":
					"54bf2945786f1e5203bbcaa1cb27948f1820ee99ad65712cfee5e4c0d723f533",
			},
			{
				"file":
					"AmazingFeature/effects/LumiAdjust/xshader/shaderLib/shaderGLES/da0d6f8dd97169211d9fdc2a2ad480c8.frag",
				"size": 2688,
				"sha256":
					"aa35f172d8e165117101fece4fb3599b60bec339f918b6ae1292e39d130c894b",
			},
			{
				"file":
					"AmazingFeature/effects/LumiGrain/xshader/shaderLib/shaderGLES/847a19bc5e2503579bbda7a07e2144b4.frag",
				"size": 4027,
				"sha256":
					"1a337c7a3b9c9157d4a9748f3de585023e172bc4f9ef32e941706597ca3ced5a",
			},
		],
		"textures": [
			{
				"name": "lut_combine_all.png",
				"file":
					"AmazingFeature/effects/LumiAdjust/resource/lut_combine_all.png",
				"size": 76712,
				"sha256":
					"3ff1a7881abaf33761eb0cea9d97bf29425561f2e2e41f845dee2ce1cda0af6a",
				"width": 289,
				"height": 374,
			},
			{
				"name": "p1.png",
				"file": "AmazingFeature/effects/LumiAdjust/image/p1.png",
				"size": 4243,
				"sha256":
					"29e6c25e52475c18ee40bca7c1d48243e2c690b550cea0a9564e45055eb9affa",
				"width": 256,
				"height": 100,
			},
			{
				"name": "p2.png",
				"file": "AmazingFeature/effects/LumiAdjust/image/p2.png",
				"size": 2336,
				"sha256":
					"12ff4090bbc48563f4fe2b4c44c1bfc055472e63322b03d5c5d1eff49d20c7a9",
				"width": 256,
				"height": 100,
			},
			{
				"name": "n1.png",
				"file": "AmazingFeature/effects/LumiAdjust/image/n1.png",
				"size": 4805,
				"sha256":
					"a57a9794516d5fc05795bd1fb0c75c8cb81ba32a19971653cb4fc0acc549a758",
				"width": 256,
				"height": 100,
			},
			{
				"name": "n2.png",
				"file": "AmazingFeature/effects/LumiAdjust/image/n2.png",
				"size": 969,
				"sha256":
					"8b968e783143b6b6ba0634f8eb7b1c2c484b25457c36139805626fda3272abf1",
				"width": 256,
				"height": 100,
			},
			{
				"name": "bk.png",
				"file": "AmazingFeature/resource/images/bk.png",
				"size": 6949,
				"sha256":
					"2ee1b91edc754b9a75456f16e245ce68056c1dacd6eababa8061e1241afd27bf",
				"width": 576,
				"height": 1024,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 12110,
			"sha256":
				"672cda233493a157d396364fbd313e9d5d29cc6a3cd6b9163c7a96fd15b6fb9e",
		},
	},
] as const;
