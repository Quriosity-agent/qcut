export const LAYER_VEIL_PRESETS = [
	{
		"family": "seek",
		"kind": "focus-finder",
		"effectId": "7651931939385052478",
		"name": "对焦镜头",
		"resourceId": "7651931939385052478",
		"packageHash": "b346f9f92a0e942655c899604fef1f92",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiGaussianBlur/xshader/shaderLib/shaderGLES/fb87d49c516c36d90d1c3bd5cd8dfdc4.frag",
			"size": 4153,
			"sha256":
				"44c9b16e34754437997911f28b52bb2e5013e08cae27f0f8edbba2704ad0ec08",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiGaussianBlur/xshader/shaderLib/shaderGLES/3cdb1c4f5b7f78cd677e4d9e4208c2f6.frag",
				"size": 4189,
				"sha256":
					"e29ce68714d322f2caedddba9cab45e4e04f228da584af8273fb26e1d15dc9c7",
			},
		],
		"textures": [],
		"streams": [
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/xiangji11",
						"prefix": "xiangji11",
						"frames": 97,
						"width": 888,
						"height": 888,
						"size": 1790770,
						"sha256":
							"dae7c8ac19c625ee25b1076e9e5e50a414d814d94e9af01bc82abb94315b76e4",
						"digits": 5,
					},
					{
						"directory": "AmazingFeature/resource/seq/xiangji3",
						"prefix": "xiangji3",
						"frames": 97,
						"width": 666,
						"height": 888,
						"size": 1375005,
						"sha256":
							"585fe82271b092788b715861fbad982b3ae9268c132b875f0d0e6f4b8f29b7e6",
						"digits": 5,
					},
					{
						"directory": "AmazingFeature/resource/seq/xiangji4",
						"prefix": "xiangji4",
						"frames": 97,
						"width": 888,
						"height": 666,
						"size": 1625673,
						"sha256":
							"3040f37057b1ce412af30742fbec34c7a3e9aee4acbea351c56e578dc5cfceb1",
						"digits": 5,
					},
					{
						"directory": "AmazingFeature/resource/seq/xiangji9",
						"prefix": "xiangji9",
						"frames": 97,
						"width": 500,
						"height": 888,
						"size": 1033827,
						"sha256":
							"b4e924b13aa657292ceea101e8ca648c80867aa1a8d5ece67eb161dc6dad6532",
						"digits": 5,
					},
					{
						"directory": "AmazingFeature/resource/seq/xiangji",
						"prefix": "xiangji",
						"frames": 97,
						"width": 888,
						"height": 500,
						"size": 1178566,
						"sha256":
							"3ef4f5e93de97924446adc48fc8afa759565ab90b5f09ff0e05cebd326ba1898",
						"digits": 5,
					},
				],
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 12613,
			"sha256":
				"ed402423f9a82b324c0720a1166162ccbb2202d61a231791dd3c079b2eccbddf",
		},
	},
	{
		"family": "seek",
		"kind": "birthday-banner",
		"effectId": "7569140741612637465",
		"name": "生日氛围",
		"resourceId": "7569140741612637465",
		"packageHash": "15f13c4185c01f55b71f72b9700454da",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_horizontal_shift",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_vertical_shift",
				"defaultValue": 0.5,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiAnimSeqLayout/xshader/shaderLib/shaderGLES/3c682a541b1c5e202449056749906f70.frag",
			"size": 4597,
			"sha256":
				"52e00a476081113b84884dd3e0c6644ed2e02989789c427e78cc329ee3b2f1de",
		},
		"stages": [],
		"textures": [
			{
				"name": "deco1.png",
				"file": "AmazingFeature/resource/images/deco1.png",
				"size": 99115,
				"sha256":
					"3af6c9400748014dbaa2824b93455afb978ef245fab96aaa416f15b3a11be408",
				"width": 2500,
				"height": 300,
			},
		],
		"streams": [
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/hb",
						"prefix": "hb",
						"frames": 10,
						"width": 500,
						"height": 300,
						"size": 293447,
						"sha256":
							"f2d6655b8f7702a5af58153c28197380a2ab248ed991fac51351a108e290c4ff",
						"digits": 2,
					},
				],
			},
		],
		"clips": [
			{
				"file": "AmazingFeature/resource/video/deco2.mp4",
				"size": 635494,
				"sha256":
					"629b15156d5723bb77bddc9a5a2a8be1c1e4cb1f538e1d2887087068057f5b3f",
				"width": 1000,
				"height": 500,
				"frames": 76,
				"fps": 25.0,
				"packed": true,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 15899,
			"sha256":
				"fc3f05c48bbcfe4885d2fafdbc69a5c057e6a4487b908175a81fac566b8a45c0",
		},
	},
	{
		"family": "seek",
		"kind": "autumn-matte",
		"effectId": "7545799264513985816",
		"name": "秋叶遮罩",
		"resourceId": "7545799264513985816",
		"packageHash": "ffe32e7686d57e879c062553afe0c393",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiUsmSharpen/xshader/shaderLib/shaderGLES/42e8ccc4174ece2abcb86167e481b52e.frag",
			"size": 1366,
			"sha256":
				"c85966021558e03313fd2eb9a6e5d43b76ae638c17c92a24fb87b88e75b7dc91",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiUsmSharpen/xshader/shaderLib/shaderGLES/6b654fa3ea4d94cd805ef88e6e2fafc3.frag",
				"size": 1650,
				"sha256":
					"10bde9160501a0e27cd7365b9686378789a449dc93aca4118f4842ee943a0f8e",
			},
		],
		"textures": [],
		"clips": [
			{
				"file": "AmazingFeature/resource/video/shou.mp4",
				"size": 372278,
				"sha256":
					"9786062c5eb18cc70ab18527ae2782abe05c214a674c7239b08dffe98809f24c",
				"width": 1280,
				"height": 360,
				"frames": 75,
				"fps": 25.0,
				"packed": true,
			},
			{
				"file": "AmazingFeature/resource/video/qiu_1.mp4",
				"size": 5502993,
				"sha256":
					"8835c0311115d492d7cfc1b21e627dce0136a506e1b45730a1a108af42cee4f4",
				"width": 1280,
				"height": 360,
				"frames": 75,
				"fps": 25.0,
				"packed": true,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 14192,
			"sha256":
				"5d1c63d395dd40e4a8a709d8e5b8033be312d667b1e45fadcccf7ecb15b29689",
		},
	},
	{
		"family": "seek",
		"kind": "amber-leak",
		"effectId": "7486264279176613144",
		"name": "复古漏光",
		"resourceId": "7486264279176613144",
		"packageHash": "3b2b4e38d74523034050ed2b4900312f",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_size",
		"defaultValue": 0.5,
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiAnimSeqLoadAndCrop/xshader/shaderLib/shaderGLES/eade43c2f1bac03288c074b3071433fe.frag",
			"size": 3694,
			"sha256":
				"c6234921ff63b614de29afe2fbe8e873b1997b1fa50b88b32147246331961de7",
		},
		"stages": [],
		"textures": [
			{
				"name": "alpha02.png",
				"file": "AmazingFeature/resource/images/alpha02.png",
				"size": 84993,
				"sha256":
					"0bdc93429942429a1dceffce9b85e28b30b20ec8c762e94527779a6abcdbebdf",
				"width": 1920,
				"height": 1080,
			},
		],
		"clips": [
			{
				"file": "AmazingFeature/resource/video/000.mp4",
				"size": 608392,
				"sha256":
					"3da48af03dcbc23fbbcf3c590a85b815c7ce6496ad54d1ae5dd4198fa438bd8a",
				"width": 640,
				"height": 360,
				"frames": 75,
				"fps": 25.0,
				"packed": false,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 23437,
			"sha256":
				"642e6745c0629960b02c585e6d77da3974aee186f516c63f01b6e450ebb721eb",
		},
	},
	{
		"family": "seek",
		"kind": "ink-wash",
		"effectId": "7627517780535004441",
		"name": "颜色晕染",
		"resourceId": "7627517780535004441",
		"packageHash": "1395c4dc77e08e1841bfcd928fc14272",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiTritone/xshader/shaderLib/shaderGLES/34e0d21ce57121217786d95a4ea964cb.frag",
			"size": 1503,
			"sha256":
				"5d4c5f6b7f65271ea754303257c6e314e202ca32c91f7273dcf79c3f2407bc00",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiBoxBlur/xshader/shaderLib/shaderGLES/4ca0832ea0e585045d79e88ffccce9fd.frag",
				"size": 2350,
				"sha256":
					"11fdfef439d076a97b76aeffd43431646a233a826ec87e97468223b28220afc7",
			},
			{
				"file":
					"AmazingFeature/effects/LumiBoxBlur/xshader/shaderLib/shaderGLES/ca33b8bb93ad39e94cbb23ba6bdc9397.frag",
				"size": 2350,
				"sha256":
					"a9c5405c86b3e969bce23905d7a53d5564d02906f6d128a1c6be3886336422c2",
			},
		],
		"textures": [],
		"clips": [
			{
				"file": "AmazingFeature/resource/video/1111.mp4",
				"size": 4822744,
				"sha256":
					"0fd0d7cfd03429f8cc190dcd3ca5a1b36caa489a313ee0ab76e3586c755c1fdc",
				"width": 960,
				"height": 960,
				"frames": 90,
				"fps": 30.0,
				"packed": false,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 7912,
			"sha256":
				"b8be94bf20992f85247a474b6c64199e061ad40e6707b6a975213425013e7d2a",
		},
	},
	{
		"family": "seek",
		"kind": "paint-sweep",
		"effectId": "7627475689838497049",
		"name": "刷新颜色",
		"resourceId": "7627475689838497049",
		"packageHash": "a76c4fdcb1a02f34a3d7db35ae0e7d25",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiTritone/xshader/shaderLib/shaderGLES/34e0d21ce57121217786d95a4ea964cb.frag",
			"size": 1503,
			"sha256":
				"5d4c5f6b7f65271ea754303257c6e314e202ca32c91f7273dcf79c3f2407bc00",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiBoxBlur/xshader/shaderLib/shaderGLES/4ca0832ea0e585045d79e88ffccce9fd.frag",
				"size": 2350,
				"sha256":
					"11fdfef439d076a97b76aeffd43431646a233a826ec87e97468223b28220afc7",
			},
			{
				"file":
					"AmazingFeature/effects/LumiBoxBlur/xshader/shaderLib/shaderGLES/ca33b8bb93ad39e94cbb23ba6bdc9397.frag",
				"size": 2350,
				"sha256":
					"a9c5405c86b3e969bce23905d7a53d5564d02906f6d128a1c6be3886336422c2",
			},
		],
		"textures": [],
		"clips": [
			{
				"file": "AmazingFeature/resource/video/666_x264.mp4",
				"size": 227481,
				"sha256":
					"1683751034e10b1a2ad05a9f41eb0092d52c7523ff77286f923dfdcfddef5e89",
				"width": 1920,
				"height": 1080,
				"frames": 90,
				"fps": 30.0,
				"packed": false,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 7987,
			"sha256":
				"8439dcc5a6664d506783afb7adcaa9d4955f884c47745b1f88b6ab63947f5c73",
		},
	},
	{
		"family": "seek",
		"kind": "glass-window",
		"effectId": "7646336618168634649",
		"name": "透镜过渡",
		"resourceId": "7646336618168634649",
		"packageHash": "411d054c6d6eb0da343e5992cf19c5d2",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiShadowHighlight/xshader/shaderLib/shaderGLES/0c6d5fcf55fb117fb3cb35742b42c76d.frag",
			"size": 944,
			"sha256":
				"fcbfa88deea0250ecb2a0aaa3e3246300f077df0772a8be18d79f6ada99af66a",
		},
		"stages": [],
		"textures": [],
		"streams": [
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/boli",
						"prefix": "boli",
						"frames": 93,
						"width": 888,
						"height": 500,
						"size": 7248679,
						"sha256":
							"a4f9167c45b32d5daebdfdaaf2e599f7be5550b5df8785e292ce7df013f12d64",
						"digits": 5,
						"startIndex": 412,
					},
				],
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 10400,
			"sha256":
				"ae7fe39c7817ed1fbffa74f2a0410e8b32b8ece81d4d20e2fd84017d71f295dc",
		},
	},
] as const;
