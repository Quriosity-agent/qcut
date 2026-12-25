export const SEEK_PLAYER_PRESETS = [
	{
		"family": "seek",
		"kind": "spectrum-player",
		"effectId": "7486100794744327478",
		"name": "频谱播放器",
		"resourceId": "7486100794744327478",
		"packageHash": "d172f216db5e37d9cc0a13d3f25faebb",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_blur",
		"defaultValue": 0.6,
		"secondarySlider": "effects_adjust_range",
		"secondaryDefault": 0.6,
		"extraControls": [
			{
				"key": "effects_adjust_size",
				"defaultValue": 0.4,
			},
			{
				"key": "effects_adjust_filter",
				"defaultValue": 0.6,
			},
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
				"AmazingFeature/xshader/shaderLib/shaderGLES/637a700853088b31cf8ebd8419632bdb.frag",
			"size": 3029,
			"sha256":
				"7ac08ff4b15790b56a1801c246422f7ef506c43da7c607922bc42b6588bbfc98",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/xshader/shaderLib/shaderGLES/e44ad3715f095b6517c20083c48629dd.frag",
				"size": 547,
				"sha256":
					"43ae73e335d36123d995fdd1c10154d4793981f78cc66a6f894e8d13517c5684",
			},
			{
				"file":
					"AmazingFeature/effects/LumiGaussianBlur/xshader/shaderLib/shaderGLES/fb87d49c516c36d90d1c3bd5cd8dfdc4.frag",
				"size": 4153,
				"sha256":
					"44c9b16e34754437997911f28b52bb2e5013e08cae27f0f8edbba2704ad0ec08",
			},
			{
				"file":
					"AmazingFeature/effects/LumiGaussianBlur/xshader/shaderLib/shaderGLES/3cdb1c4f5b7f78cd677e4d9e4208c2f6.frag",
				"size": 4189,
				"sha256":
					"e29ce68714d322f2caedddba9cab45e4e04f228da584af8273fb26e1d15dc9c7",
			},
			{
				"file":
					"AmazingFeature/xshader/shaderLib/shaderGLES/10f81e4327fdf0cc35085615da9fb37b.frag",
				"size": 1160,
				"sha256":
					"f2aa51038a2c6d6ad56e8a727b0c44b17141425ea158ce2899237a822814f024",
			},
			{
				"file":
					"AmazingFeature/effects/LumiBrightness/xshader/shaderLib/shaderGLES/e787ef5473113ce6d76b810cb801dfea.frag",
				"size": 743,
				"sha256":
					"94d8e0cf2eb5402b62e26ff493e11f9f610511d38aa9d9401b672805ce32a2bf",
			},
			{
				"file":
					"AmazingFeature/xshader/shaderLib/shaderGLES/5a04ed968cedcd3d655582776f5d2773.frag",
				"size": 683,
				"sha256":
					"c53b2b2db0f91d254d839de782bbdac62fcb023efc2f9d524419039ae09aec3e",
			},
			{
				"file":
					"AmazingFeature/xshader/shaderLib/shaderGLES/02dc60f450f8a2dac44c64f18c774d36.frag",
				"size": 3453,
				"sha256":
					"2a309bd3da9193139f646933903d28ef86a79a24eb68cfc744e58dc3914303d2",
			},
		],
		"textures": [
			{
				"name": "circle.png",
				"file": "AmazingFeature/image/circle.png",
				"size": 1517,
				"sha256":
					"1b17fe59b4850a26f167a2687341af35cd14cdd1de2ae9d0c0b46dfd4515c9b6",
				"width": 256,
				"height": 47,
			},
			{
				"name": "High-DefinitionAudio.png",
				"file": "AmazingFeature/image/High-DefinitionAudio.png",
				"size": 5239,
				"sha256":
					"2338edd24ce32b516086a298c9096efa43d591e572eec9a485bc8a0d9220f78c",
				"width": 417,
				"height": 58,
			},
			{
				"name": "24bit-96kHz.png",
				"file": "AmazingFeature/image/24bit-96kHz.png",
				"size": 2534,
				"sha256":
					"acdde83d210d451ca82ca729bfb7c84603a737c5fce075febda8a08c592b5d91",
				"width": 188,
				"height": 39,
			},
			{
				"name": "play.png",
				"file": "AmazingFeature/image/play.png",
				"size": 4864,
				"sha256":
					"3457801d4f40c95fd300b0095af51425e2620785fac33b49b83aa920eed7fda4",
				"width": 550,
				"height": 104,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/SeekModeScript.lua",
			"size": 82931,
			"sha256":
				"5d9154c2b91d7fddc633bb3ff6614fdc724de30276fdf04883edfe311df1ce9d",
		},
	},
] as const;
