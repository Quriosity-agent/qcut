export const LAYER_COUNTDOWN_PRESETS = [
	{
		"family": "seek",
		"kind": "countdown-two",
		"effectId": "7449262940080837129",
		"name": "倒计时II",
		"resourceId": "7449262940080837129",
		"packageHash": "f3a56b61e8254873d4d29dd2651db54c",
		"category": "39654",
		"vip": true,
		"slider": "",
		"defaultValue": 0,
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
			{
				"file":
					"AmazingFeature/effects/LumiAnimSeqLoadAndCrop/xshader/shaderLib/shaderGLES/eade43c2f1bac03288c074b3071433fe.frag",
				"size": 3694,
				"sha256":
					"c6234921ff63b614de29afe2fbe8e873b1997b1fa50b88b32147246331961de7",
			},
		],
		"textures": [],
		"streams": [
			{
				"fps": 25,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/DJS3",
						"prefix": "DJS3_",
						"frames": 75,
						"width": 640,
						"height": 360,
						"size": 634665,
						"sha256":
							"cc7d8248ab71cea5ae16c78be4f9cc1a0d345b6b0558da900249a2c16503b645",
						"digits": 5,
					},
				],
				"rgbaAlpha": true,
			},
		],
	},
	{
		"family": "seek",
		"kind": "midnight-count",
		"effectId": "7577701736979123480",
		"name": "零点倒计时",
		"resourceId": "7577701736979123480",
		"packageHash": "1e9d1bed0ba9e8908bc74e2c7132ffc8",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.36363636363636,
		"secondarySlider": "effects_adjust_blur",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_luminance",
				"defaultValue": 0.5,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiDirectionalBlurs/xshader/shaderLib/shaderGLES/055a9fb689e266e9355cbb5563ef4324.frag",
			"size": 4385,
			"sha256":
				"1da1713995197fd367ceac1eda967822e8589558e1486d99017ea2e264f98d11",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiAnimSeqLoadAndCrop/xshader/shaderLib/shaderGLES/eade43c2f1bac03288c074b3071433fe.frag",
				"size": 3669,
				"sha256":
					"cad2966ff735e42a7a8216d079ed833dd1f40764b1a19f39e2a711f038209109",
			},
		],
		"textures": [],
		"streams": [
			{
				"fps": 24,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/3210",
						"prefix": "321_",
						"frames": 36,
						"width": 1280,
						"height": 500,
						"size": 3667874,
						"sha256":
							"fe78ab7fbf66a58f6bc7e00a8a59b1f6a8833c843bcadce6b5c4136b649c2ad6",
						"digits": 5,
					},
				],
				"rgbaAlpha": true,
			},
		],
	},
	{
		"family": "seek",
		"kind": "film-count",
		"effectId": "7577967670033861912",
		"name": "电影倒计时",
		"resourceId": "7577967670033861912",
		"packageHash": "dd996cde08d9e656b2744f5ae1934ca2",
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
			{
				"file":
					"AmazingFeature/effects/LumiAnimSeqLoadAndCrop/xshader/shaderLib/shaderGLES/eade43c2f1bac03288c074b3071433fe.frag",
				"size": 3669,
				"sha256":
					"cad2966ff735e42a7a8216d079ed833dd1f40764b1a19f39e2a711f038209109",
			},
		],
		"textures": [],
		"clips": [
			{
				"file": "AmazingFeature/resource/video/32111.mp4",
				"size": 266931,
				"sha256":
					"d1706902281a951136e6296ae79eedd400f2e4faf6dda163e4e67e34aeec915e",
				"width": 1024,
				"height": 512,
				"frames": 77,
				"fps": 25.0,
				"packed": true,
			},
			{
				"file": "AmazingFeature/resource/video/32134.mp4",
				"size": 217207,
				"sha256":
					"aaf8506847bf794fa1c961c7507ce60db41310247e4f064ac5423d9e9230345b",
				"width": 768,
				"height": 512,
				"frames": 77,
				"fps": 25.0,
				"packed": true,
			},
			{
				"file": "AmazingFeature/resource/video/32143.mp4",
				"size": 289781,
				"sha256":
					"ea9e0f3fc1f1e84eb43e3633a9948b954437e7707227083b5e56a29b40808a59",
				"width": 1280,
				"height": 480,
				"frames": 77,
				"fps": 25.0,
				"packed": true,
			},
			{
				"file": "AmazingFeature/resource/video/321916.mp4",
				"size": 355339,
				"sha256":
					"5d48cf7fc7b7a68ea9b04f6914a4c025bdbed0c21705ecacedd3d44a782fc064",
				"width": 1152,
				"height": 1024,
				"frames": 77,
				"fps": 25.0,
				"packed": true,
			},
			{
				"file": "AmazingFeature/resource/video/321169.mp4",
				"size": 227585,
				"sha256":
					"f3f7b63c3e437f12e56ffa7a08e606d1deafa55be3a2c13288400ab5b1106c45",
				"width": 1280,
				"height": 360,
				"frames": 77,
				"fps": 25.0,
				"packed": true,
			},
		],
	},
	{
		"family": "seek",
		"kind": "metal-count",
		"effectId": "7637093745523019032",
		"name": "金属倒计时",
		"resourceId": "7637093745523019032",
		"packageHash": "533a10eee10d063b510276aaa0b4a6d3",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_blur",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_size",
				"defaultValue": 0.66666666666667,
			},
		],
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
			{
				"file":
					"AmazingFeature/effects/LumiAnimSeqLoadAndCrop/xshader/shaderLib/shaderGLES/eade43c2f1bac03288c074b3071433fe.frag",
				"size": 3669,
				"sha256":
					"cad2966ff735e42a7a8216d079ed833dd1f40764b1a19f39e2a711f038209109",
			},
		],
		"textures": [],
		"clips": [
			{
				"file": "AmazingFeature/resource/video/3211.8s8.0.mp4",
				"size": 2246860,
				"sha256":
					"9d281cc6ee0c54c603c97d17ad7c02c289475aa564b502ececca552595224472",
				"width": 1250,
				"height": 1000,
				"frames": 54,
				"fps": 30.0,
				"packed": true,
			},
		],
	},
] as const;
