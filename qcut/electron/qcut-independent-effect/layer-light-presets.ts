export const LAYER_LIGHT_PRESETS = [
	{
		"family": "seek",
		"kind": "six-led",
		"effectId": "7573966645312638233",
		"name": "LED灯光",
		"resourceId": "7573966645312638233",
		"packageHash": "65026544261c222c0a242f6f36f876b5",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_luminance",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_color",
				"defaultValue": 0.505,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiTemperatureTone/xshader/shaderLib/shaderGLES/f6f986ea59ba02168b51f0f14e3b21b4.frag",
			"size": 457,
			"sha256":
				"6c71667cd99dfa654e4f7cd53723fb3858429666ee73156b7595e4f0bc17d2b8",
		},
		"stages": [],
		"textures": [],
		"streams": [
			{
				"rgbaAlpha": true,
				"fps": 25,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/12",
						"prefix": "2_",
						"frames": 75,
						"width": 407,
						"height": 640,
						"size": 8051348,
						"sha256":
							"bc3b89c21350ec1cd4281cb5f5bbb801ff8ecdb2dd3a385a9e9baec35886f61d",
						"digits": 5,
					},
				],
			},
			{
				"rgbaAlpha": true,
				"fps": 25,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/21",
						"prefix": "21_",
						"frames": 75,
						"width": 290,
						"height": 163,
						"size": 1700378,
						"sha256":
							"bcfeb3d09ed51f179d8c791021583d11e22e4caad4b02e88be0ce10db2548dbe",
						"digits": 5,
					},
				],
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 45536,
			"sha256":
				"b6b200b62f843a4e22a0d4b9d5b44172fa84ffe1ac474694e1885cdc56e8cac2",
		},
	},
	{
		"family": "seek",
		"kind": "summer-night",
		"effectId": "7569164510464904499",
		"name": "白色仲夏夜",
		"resourceId": "7569164510464904499",
		"packageHash": "1bb56b41a61af5be9a582001996a5ba9",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_filter",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_color",
		"secondaryDefault": 0.5675,
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiTemperatureTone/xshader/shaderLib/shaderGLES/f6f986ea59ba02168b51f0f14e3b21b4.frag",
			"size": 457,
			"sha256":
				"6c71667cd99dfa654e4f7cd53723fb3858429666ee73156b7595e4f0bc17d2b8",
		},
		"stages": [],
		"textures": [
			{
				"name": "mask.png",
				"file": "AmazingFeature/resource/images/mask.png",
				"size": 6700,
				"sha256":
					"23b3d09479b6cddc6022528b06852498d9bb4f855f778f28c2fbed83c745f475",
				"width": 1000,
				"height": 1000,
			},
		],
		"clips": [
			{
				"file": "AmazingFeature/resource/video/2.mp4",
				"size": 1322245,
				"sha256":
					"dfe50a89e9a3828ff221b603473826f43205b2b4325fe0c7c60b9503fe49b39f",
				"width": 1080,
				"height": 540,
				"frames": 89,
				"fps": 30.0,
				"packed": true,
			},
			{
				"file": "AmazingFeature/resource/video/1.mp4",
				"size": 1242889,
				"sha256":
					"4f3f3591209df375a465f35f9a37ff0f91f4e27a6f0d2e99d62d3a72100875e1",
				"width": 1080,
				"height": 540,
				"frames": 89,
				"fps": 30.0,
				"packed": true,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 14770,
			"sha256":
				"ad8ea7533a97e760cd60805f05dd5a8daeb79280129a5c00a2845f0150cad29c",
		},
	},
	{
		"family": "seek",
		"kind": "silk-fireworks",
		"effectId": "7551345362745937214",
		"name": "国庆烟花",
		"resourceId": "7551345362745937214",
		"packageHash": "b8bb25895a150312d21e53a5dad70ae7",
		"category": "7729",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiTemperatureTone/xshader/shaderLib/shaderGLES/f6f986ea59ba02168b51f0f14e3b21b4.frag",
			"size": 457,
			"sha256":
				"6c71667cd99dfa654e4f7cd53723fb3858429666ee73156b7595e4f0bc17d2b8",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiSaturation/xshader/shaderLib/shaderGLES/e2647663d9a4d2e4272be5df1b56c8c3.frag",
				"size": 606,
				"sha256":
					"774ebaf8b2b3191ee66deda1fa3824d51f95eb1579727b25d8f42cd36c7321d1",
			},
		],
		"textures": [],
		"clips": [
			{
				"file": "AmazingFeature/resource/video/sichou-9-16_mp4.mp4",
				"size": 287098,
				"sha256":
					"78376be49057bd6e5bbc6afb11e41f30b56641b20afe5df9de2baa03378f681d",
				"width": 562,
				"height": 500,
				"frames": 90,
				"fps": 30.0,
				"packed": true,
			},
			{
				"file": "AmazingFeature/resource/video/yanhua-9-16_mp4.mp4",
				"size": 738744,
				"sha256":
					"115bfa221c792fb7284b255b482a7372c6592e82200a645c90cb9de1c2bc52d7",
				"width": 574,
				"height": 510,
				"frames": 90,
				"fps": 30.0,
				"packed": true,
			},
			{
				"file": "AmazingFeature/resource/video/sichou3-4_mp4.mp4",
				"size": 409764,
				"sha256":
					"db5688630a480cca3cae4ab696de666e1d86f440596e7ecae1d4562b1db30d14",
				"width": 750,
				"height": 500,
				"frames": 90,
				"fps": 30.0,
				"packed": true,
			},
			{
				"file": "AmazingFeature/resource/video/yanhua-3-4_mp4_2.mp4",
				"size": 1066968,
				"sha256":
					"588335859dc23e8366dad421e3b528e04a621277ca8023406a605ac34e5d05f7",
				"width": 764,
				"height": 510,
				"frames": 90,
				"fps": 30.0,
				"packed": true,
			},
			{
				"file": "AmazingFeature/resource/video/sichou-1-1_mp4.mp4",
				"size": 448340,
				"sha256":
					"4e8da416a9920be0b970452da81d623438ca7f1724fa7f44d19728e9ecd419c1",
				"width": 1000,
				"height": 500,
				"frames": 90,
				"fps": 30.0,
				"packed": true,
			},
			{
				"file": "AmazingFeature/resource/video/yanhua-1-1_mp4.mp4",
				"size": 1392444,
				"sha256":
					"7114ea47eb70b3c9bd5080813e88284ec15b5c69bf315dc378d54b03859b3812",
				"width": 1020,
				"height": 510,
				"frames": 90,
				"fps": 30.0,
				"packed": true,
			},
			{
				"file": "AmazingFeature/resource/video/sichou-4-3_mp4.mp4",
				"size": 529316,
				"sha256":
					"19d385e30243d30148f8e5a240d75f4b95b4c52aa2dd794914853abed564dd7c",
				"width": 1332,
				"height": 500,
				"frames": 90,
				"fps": 30.0,
				"packed": true,
			},
			{
				"file": "AmazingFeature/resource/video/yanhua-4-3_mp4.mp4",
				"size": 1659007,
				"sha256":
					"592c5eb68dd439bbe33dfaff9fb88f54bf40f34f63c7314bb956b40b52396cd0",
				"width": 1360,
				"height": 510,
				"frames": 90,
				"fps": 30.0,
				"packed": true,
			},
			{
				"file": "AmazingFeature/resource/video/sichou-16-9.mp4",
				"size": 581853,
				"sha256":
					"3b4bb9520fb84aa91f26445e96661c94fe87d505523ab7e046598ec9e2dcefa8",
				"width": 1778,
				"height": 500,
				"frames": 90,
				"fps": 30.0,
				"packed": true,
			},
			{
				"file": "AmazingFeature/resource/video/yanhua-16-9.mp4",
				"size": 1711486,
				"sha256":
					"103bd88f57f37e94767e787440b6f2604a2dcdf2ff9b22052d685c7aa3d7f7c1",
				"width": 1812,
				"height": 510,
				"frames": 90,
				"fps": 30.0,
				"packed": true,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 14690,
			"sha256":
				"9f860716346d1e9363c250c4764a77780e3f8731f4931b2eae2e44f8c641ec29",
		},
	},
] as const;
