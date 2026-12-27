export const PORTRAIT_WEATHER = [
	{
		"family": "portrait-effect",
		"kind": "portrait-lumi",
		"effectId": "7572423361196772649",
		"name": "怪奇闪电",
		"resourceId": "7572423361196772649",
		"packageHash": "8b1ca598462d7b956dd9f05be250ee5d",
		"category": "5913750",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_luminance",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_background_animation",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_filter",
				"defaultValue": 0.5,
			},
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiExportData.lua"],
			"size": 20419,
			"sha256":
				"5fcc70f09f8f6f7337f1dbbc1c4a46c764d9ad214a5c18523fc33eddb62f2f34",
		},
		"shaders": [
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
					"LumiTritone",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"34e0d21ce57121217786d95a4ea964cb.frag",
				],
				"size": 1503,
				"sha256":
					"5d4c5f6b7f65271ea754303257c6e314e202ca32c91f7273dcf79c3f2407bc00",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiExposure",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"67c37d63b6641470e23746fa4ea19d70.frag",
				],
				"size": 1584,
				"sha256":
					"fc454c49d1062b25b97d24ff533183c95542b70c9aa4f9d77ca4bf217b008658",
			},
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
		],
		"layout": "lightning",
		"clips": [
			{
				"file": "AmazingFeature/resource/video/1.mp4",
				"size": 841663,
				"sha256":
					"2d5e2807859a9dfa15f83b237ebde4181393c6b3c943afded62714a918941c68",
				"width": 810,
				"height": 810,
				"fps": 30,
				"frames": 90,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/wuyun2222.mp4",
				"size": 862201,
				"sha256":
					"d36eaf88c3b2e53517a1a33f96882814f41398f1459856999d29bf2c7d8d8517",
				"width": 1080,
				"height": 540,
				"fps": 30,
				"frames": 90,
				"packed": true,
			},
		],
		"streams": [],
		"images": [],
	},
	{
		"family": "portrait-effect",
		"kind": "portrait-lumi",
		"effectId": "7407723909858004264",
		"name": "腾云驾雾",
		"resourceId": "7405560326650860042",
		"packageHash": "b915249b73883774cdd5567be58c5d4d",
		"category": "5913750",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0,
		"extraControls": [
			{
				"key": "effects_adjust_vertical_shift",
				"defaultValue": 0,
			},
			{
				"key": "effects_adjust_color",
				"defaultValue": 0,
			},
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 0,
			},
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiExportData.lua"],
			"size": 19108,
			"sha256":
				"6363dee5ddd46be81644d227afde02bef7e92ff557fbce6eb2d789ecd6c2a7a8",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"3974d7bcc13ccc0837b37fd48b4e2c7c",
					"shaderGLES",
					"58b90b3b649831390b823fbe79d835dc.frag",
				],
				"size": 1214,
				"sha256":
					"05db3f2a4401bac754426841b9ad94df5e5cdd18b355c96ed1bc03af58d0c108",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"00dc3ecc54004dbb5d73ae8c7767eedd",
					"shaderGLES",
					"81bcaef2c6838946628410e2415a5f0c.frag",
				],
				"size": 743,
				"sha256":
					"94d8e0cf2eb5402b62e26ff493e11f9f610511d38aa9d9401b672805ce32a2bf",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"19d61274e23f9702b7bad99e3742beee",
					"shaderGLES",
					"fe45fb612063b54166f2067a2460c7a1.frag",
				],
				"size": 606,
				"sha256":
					"774ebaf8b2b3191ee66deda1fa3824d51f95eb1579727b25d8f42cd36c7321d1",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"3c406d78cf7daf8b0cc038f6df8b5fe7",
					"shaderGLES",
					"f8e6eba8cac92eefc6b4f739a97afc94.frag",
				],
				"size": 3694,
				"sha256":
					"c6234921ff63b614de29afe2fbe8e873b1997b1fa50b88b32147246331961de7",
			},
		],
		"layout": "clouds",
		"clips": [
			{
				"file": "AmazingFeature/resource/video/back.mp4",
				"size": 3775401,
				"sha256":
					"6de6abde38d9dee145717f1af41829f7d2493f327e3717dd982d7337794cdd61",
				"width": 1200,
				"height": 800,
				"fps": 30,
				"frames": 120,
				"packed": true,
			},
			{
				"file": "AmazingFeature/resource/video/front.mp4",
				"size": 4265132,
				"sha256":
					"a1fb47edab4a79b004ec450a7ceefea2a7823bfd53332da996eb313cd7da7aa7",
				"width": 1200,
				"height": 800,
				"fps": 30,
				"frames": 120,
				"packed": true,
			},
		],
		"streams": [],
		"images": [],
	},
] as const;
