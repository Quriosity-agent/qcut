export const LAYER_FLIGHT_CASCADE_PRESETS = [
	{
		"family": "seek",
		"kind": "color-shake",
		"effectId": "7399496772088794368",
		"name": "彩光摇晃",
		"resourceId": "7359557508014281268",
		"packageHash": "1e2a740ec51f4122489ffb86a8f776b4",
		"category": "7730",
		"vip": true,
		"slider": "effects_adjust_intensity",
		"defaultValue": 0.4,
		"secondarySlider": "effects_adjust_speed",
		"secondaryDefault": 0.3,
		"extraControls": [
			{
				"key": "effects_adjust_luminance",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_color",
				"defaultValue": 0,
			},
			{
				"key": "effects_adjust_range",
				"defaultValue": 0.5,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/1275d196da17d922156c9efa4ee98d14/shaderGLES/5a7df57bc48e55037de4478a96040a9c.frag",
			"size": 1253,
			"sha256":
				"326c2502b1c77247503949f09dcb8b5fe2ce4234fcd648538b5fe117850eba18",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/8b04603b6e8f36571bd9988217128744/shaderGLES/306215d3641d6b6b0bd4ef6ee9472b46.frag",
				"size": 2461,
				"sha256":
					"c3139b414dc9d1dafde1b36108ba4b736cc6fd60fd8fa009f5595f5542dd10d8",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/68d8318fec0c95c980c6076b0aa85178/shaderGLES/ec1f4a5e89a21fd925121e34fbea0714.frag",
				"size": 1138,
				"sha256":
					"860d345de9e8ffe2e0f97a5445a553ddae2eb8442e81cd1d612ef997510b0ec7",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/3a3079f2e27f57f5d13c52c41c46671a/shaderGLES/525eb00f8eda2345171b88a7c9f41784.frag",
				"size": 1835,
				"sha256":
					"9a5ffa0df845bbfd6cbb127a639ec4b435defc34e925203ec95803b37a63dca8",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/b27f803c784c4743cf4db8abb3a25c24/shaderGLES/60d5b8f1d93613df46b001bd9487def6.frag",
				"size": 4040,
				"sha256":
					"8c246de4851864d531e96791aab6f32184771b3ca479290d2760cb350ad6b598",
			},
		],
		"textures": [
			{
				"name": "LumiSolidColor#0380FFFF.png",
				"file": "AmazingFeature/resource/images/LumiSolidColor#0380FFFF.png",
				"size": 70,
				"sha256":
					"124fae65edda1dea1f5072a85014ba808cf868cb31b8ab8b86ca9c457afcd0a1",
				"width": 1,
				"height": 1,
			},
			{
				"name": "LumiSolidColor#D61100FF.png",
				"file": "AmazingFeature/resource/images/LumiSolidColor#D61100FF.png",
				"size": 70,
				"sha256":
					"a1fa643052e0201be1a2587546bc6a4430c48cee79bdcafb3fb9774dcb3f2860",
				"width": 1,
				"height": 1,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 32067,
			"sha256":
				"cabac21bb59b3c1f7ce77db43b084ac65925cfe9312984711aa240ebf4e1b275",
		},
	},
	{
		"family": "seek",
		"kind": "flash-flight",
		"effectId": "7399492349744729378",
		"name": "快闪运镜",
		"resourceId": "7366140711969755674",
		"packageHash": "d1e23670089714a101eb37e4f0e68f8d",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_luminance",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_blur",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_background_animation",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_sharpen",
				"defaultValue": 0.5,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/7b6db4120d4ef42cde03a0904ae64772/shaderGLES/30e33c08b62b427d181f8de4cd14741b.frag",
			"size": 1138,
			"sha256":
				"860d345de9e8ffe2e0f97a5445a553ddae2eb8442e81cd1d612ef997510b0ec7",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/41eccf558e7e41d1937f7c6e7a9ba8e4/shaderGLES/46481c79783b336fcbf9f2c9dd147d2e.frag",
				"size": 1835,
				"sha256":
					"9a5ffa0df845bbfd6cbb127a639ec4b435defc34e925203ec95803b37a63dca8",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/5310b936e52c0234f97e642eaedeae03/shaderGLES/d9a202133b510b8bd8da409b106991d0.frag",
				"size": 4040,
				"sha256":
					"8c246de4851864d531e96791aab6f32184771b3ca479290d2760cb350ad6b598",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/6c1a1bc9e6e4c202d9f42ed4d6fedb0d/shaderGLES/84e8d138e7922dd37dc99301366bfa3a.frag",
				"size": 1058,
				"sha256":
					"37ac4cd0e3106d7acca7fe25b28c62487a5b833f01504edc0608cdbc15ff6234",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/50af1802e625dce5cb61154b840df122/shaderGLES/1370790a0054c9dfd3fca23034250f42.frag",
				"size": 3421,
				"sha256":
					"aa84d00983b44616a132748ac8cf767d3dfdecc3ab760bebda2b82d6859cd621",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/a37c588ee30462d7186839bac3d86f95/shaderGLES/ad294dac1b35d740fffb4f3bae4ca75d.frag",
				"size": 3837,
				"sha256":
					"a14e37cc9c06e06038301826f906701fb746345f0894334a4b6b139b03f13a1e",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/4c945aa0aeb382e22ee7323c59bb0b20/shaderGLES/159f39627e1100a0ada549b15b8bbf62.frag",
				"size": 3421,
				"sha256":
					"a866df6d2599ee92345da49c338a5f743b4537d227481c38f42737b9c6fa8121",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/e297fb5e62fc0c6b14986cc6dfb49503/shaderGLES/ab28662f00ee3c198d66a024e593363e.frag",
				"size": 3837,
				"sha256":
					"ed7993f5ce61802499fe2c9bb71ffa863b6ee13ba32aa1e08813bf5096ef53e9",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/da7c8e85ef2f5ce1afdf0af711eb4198/shaderGLES/723b82ea0b172321b8f94bcb5a1a3aab.frag",
				"size": 4904,
				"sha256":
					"1e4ecf585489c02112a0738a2a648732517f1eee54a6f244da88a34be7d84b48",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/c0d1df237ca27ea762bf824a2a8078fd/shaderGLES/cde146a50cefa19c0e84de89373ad2ca.frag",
				"size": 1777,
				"sha256":
					"5e5a77fd997d41a6c662a88c518559a4fbd86b899edce2ad5b78c8ff98bf37d3",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/8180521febef29f4c035ff800a9c601a/shaderGLES/ae2b9305c6035d019d6dedbeb48e44b2.frag",
				"size": 1737,
				"sha256":
					"37a2b855383f266d020b6650cee037b434bdf8cdb92c5c1a19fd3f73bdfd116b",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/8a865ebbe93974f916cdfe243703cc91/shaderGLES/80bbdc7f15f1b5a7fbcdd68dd4fa652e.frag",
				"size": 1833,
				"sha256":
					"8404a08c816322744a2780d8a81baaf5fd5bcc1bd2b531a6a58da11852db3890",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/4cb324c8176d9a55e89e1bf8e4127219/shaderGLES/782b6c355beb0d9d71c00f42acc851f5.frag",
				"size": 6881,
				"sha256":
					"a29ee6a07bb6be792c45ec59666e1e904c0ea5166b1c365d61a91e43d5516747",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/73017272b52a5e1300eb2ae6cf80b136/shaderGLES/d08dcefe333f05638cac2577165036a5.frag",
				"size": 6915,
				"sha256":
					"5ad530b5f09b4da03b13fd0b385ac629067f6bf1774b00cec559f10add2ea50e",
			},
		],
		"textures": [],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 29794,
			"sha256":
				"6ae38c57355f2197edca70554b74c861d71036a54e5871482b01afea4009a2f8",
		},
	},
] as const;
