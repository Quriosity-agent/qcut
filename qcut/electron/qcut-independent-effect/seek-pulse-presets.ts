export const SEEK_PULSE_PRESETS = [
	{
		"family": "seek",
		"kind": "impact-flash",
		"effectId": "7395460422771526912",
		"name": "打击",
		"resourceId": "6971302911317905956",
		"packageHash": "b2825c9168fd6e61dbae29c5726f9dd4",
		"category": "5913857",
		"vip": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.55,
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/09940b5f05b586a8cc26cfd5338f8367/shaderGLES/86bdd8b04ebcc1250eba0a0c683d5f36.frag",
			"size": 877,
			"sha256":
				"4744f2c8f9826d5390652f577e4674e918b47ad7c92e25dc1a552e90953db02b",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/29af4cd73db04d68a295dca83fa7c4d3/shaderGLES/3ef287aed3bf450edb7dd0b9c8438a49.frag",
				"size": 331,
				"sha256":
					"58cad90edc47ea4a6c830a63b88c4f225c638698cc6d9b0e61c9f83222a1f523",
			},
		],
		"textures": [],
		"streams": [
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/seq/flash",
						"prefix": "flash_",
						"frames": 33,
						"width": 500,
						"height": 500,
						"size": 698850,
						"sha256":
							"14bbc53029e1579c04e9a0e70d53210be390245301a870b102f663a120039948",
						"digits": 4,
					},
				],
				"paletteAlpha": true,
			},
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/seq/glow",
						"prefix": "glow_",
						"frames": 33,
						"width": 720,
						"height": 720,
						"size": 1403299,
						"sha256":
							"3b5ba7265ea9282154b28060360f134edb8abc83dca35eddd1bf162cf6ded9f7",
						"digits": 4,
					},
				],
				"paletteAlpha": true,
			},
		],
	},
	{
		"family": "seek",
		"kind": "time-stop",
		"effectId": "7399492503084240168",
		"name": "时间停止",
		"resourceId": "6948722700286169631",
		"packageHash": "94b3ae8497d8e57b93250f78760c3c6d",
		"category": "27966",
		"vip": false,
		"slider": "",
		"defaultValue": 0,
		"fragment": {
			"file":
				"gaussBlur/Library/ShaderData/145a13dff4bfd5a442017bac405020cc/shaderGLES/60278a030214dfa26d28853f2c635656.frag",
			"size": 1328,
			"sha256":
				"076ba8ad462e7d4cd15b5c90f5a24b0315b29d7abad3ae7f63b6434e01022c89",
		},
		"stages": [
			{
				"file":
					"gaussBlur/Library/ShaderData/388cc32f1c02fef35c0980121332b0b0/shaderGLES/8c791fc83cfe98c9c0efe385f48d7863.frag",
				"size": 10306,
				"sha256":
					"548e2cadfb5bd8687ab3cd62c7567c1b6a35c8d9c4fdcc19c95e427947dc0b43",
			},
			{
				"file":
					"gaussBlur/Library/ShaderData/e5fe5981f98add7fbc8baecf528bd514/shaderGLES/48213d98b2f1f1ba204ee937553d848a.frag",
				"size": 950,
				"sha256":
					"abdd349c8abf407c5dae5fa7e4a338e525d3143c3be351a66840afa2f61a4170",
			},
		],
		"textures": [
			{
				"name": "filter.png",
				"file": "gaussBlur/image/filter.png",
				"size": 2095,
				"sha256":
					"c7e00507981bc06c2dded864c622fbadaae8e189cb64055c08606f2ce0cc4771",
				"width": 512,
				"height": 512,
			},
			{
				"name": "lookup.png",
				"file": "gaussBlur/image/lookup.png",
				"size": 152288,
				"sha256":
					"bc79cb2d2fcc0d86f9eee8c12b636a953ddec30f95c1d4a25cf4afa8003ef741",
				"width": 512,
				"height": 512,
			},
			{
				"name": "filter1.png",
				"file": "gaussBlur/image/filter1.png",
				"size": 89295,
				"sha256":
					"98c43c31aa3b600a608cfb8307f033676561df4619f7fa23bf41d4a224337838",
				"width": 512,
				"height": 512,
			},
		],
		"streams": [
			{
				"fps": 16,
				"strips": [
					{
						"directory": "gaussBlur/seq/chongji",
						"prefix": "chongji_",
						"frames": 33,
						"width": 500,
						"height": 500,
						"size": 2238634,
						"sha256":
							"9af33179f464fabda62e98e497f6d5bf1d31d18ad9cde6decaf79568a4a384ca",
						"digits": 3,
					},
				],
				"rgbaAlpha": true,
			},
		],
	},
	{
		"family": "seek",
		"kind": "neon-rim",
		"effectId": "7399492574798466319",
		"name": "霓虹摇摆",
		"resourceId": "6925387220073320974",
		"packageHash": "c1f584bfb8611ccd86f4556fdeed61aa",
		"category": "7730",
		"vip": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_luminance",
		"secondaryDefault": 1,
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/42a3e3acd36ebfa87c88199c6e80d01d/shaderGLES/429fcf6d2709fff59a111ffeacaea5d0.frag",
			"size": 1552,
			"sha256":
				"b8216b49595366580e8f473973a74554a5d98e777509fbd63c6cc908f584cbb4",
		},
		"stages": [],
		"textures": [
			{
				"name": "color cycle.png",
				"file": "AmazingFeature/image/color cycle.png",
				"size": 1169,
				"sha256":
					"b3d90dc7e9ef7a4946d4d053cfe7f2762b6380b16d5142d8026b7e667cbde8b5",
				"width": 256,
				"height": 80,
			},
		],
	},
	{
		"family": "seek",
		"kind": "white-rim",
		"effectId": "7399496326389484834",
		"name": "白色描边",
		"resourceId": "6953169122649707045",
		"packageHash": "519c2a0eb3c935d5cc1478ede8fa8a01",
		"category": "7730",
		"vip": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_horizontal_shift",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_vertical_shift",
				"defaultValue": 0.5,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/3da6afec0de28928d4a3188066d3527f/shaderGLES/85fb8574c3eb805e793938c1330e8033.frag",
			"size": 856,
			"sha256":
				"4635dbfb37ccf7c1f319f01845ef4fbf326049e706f1b4b80966d3f78413ec36",
		},
		"stages": [],
		"textures": [],
	},
	{
		"family": "seek",
		"kind": "color-echo",
		"effectId": "7399498059249388840",
		"name": "彩色重影",
		"resourceId": "6995746173772370469",
		"packageHash": "6e209629e3acdf9a2f306f66c8fbb63e",
		"category": "5913857",
		"vip": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 1,
		"extraControls": [
			{
				"key": "effects_adjust_filter",
				"defaultValue": 0.8,
			},
		],
		"fragment": {
			"file":
				"tuowei/Library/ShaderData/6ddd2efdca2146d7496d7d1d90e233c8/shaderGLES/d30dafb98aeb96a30de735747aaa27a0.frag",
			"size": 1700,
			"sha256":
				"ef577c07e02899810f322514bcbe09d726e2630e8a8fad459d401b141a767e15",
		},
		"stages": [],
		"textures": [
			{
				"name": "filter.png",
				"file": "tuowei/image/filter.png",
				"size": 248753,
				"sha256":
					"2d7f49fc42e118afd4837bf9fdecdbdf90967bacfcb22f415b6a52048ff60a5d",
				"width": 512,
				"height": 512,
			},
		],
	},
	{
		"family": "seek",
		"kind": "natural-glitter",
		"effectId": "7399493871979203880",
		"name": "自然",
		"resourceId": "6843319885339038216",
		"packageHash": "11738e6dac062fb19f22fd4f89766917",
		"category": "15502",
		"vip": false,
		"slider": "effects_adjust_size",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_number",
		"secondaryDefault": 1,
		"extraControls": [
			{
				"key": "effects_adjust_filter",
				"defaultValue": 1,
			},
			{
				"key": "effects_adjust_rotate",
				"defaultValue": 0,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/073b6fdcdbb303a7585c7a434f6c25eb/shaderGLES/618da5004746d023e9780dc7ef21d8c5.frag",
			"size": 1301,
			"sha256":
				"ca7396fca71e8cfabf9e36de75bd78f0d222f8d5bb41054dfdd14e4d10f7cee8",
		},
		"stages": [],
		"textures": [
			{
				"name": "filter.png",
				"file": "AmazingFeature/image/filter.png",
				"size": 492789,
				"sha256":
					"9125ff989d51de17a4229cb11a9fe1b81a50d0e0e8193a80352d902cf6359dd3",
				"width": 512,
				"height": 512,
			},
		],
	},
] as const;
