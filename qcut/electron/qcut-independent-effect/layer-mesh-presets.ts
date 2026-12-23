export const LAYER_MESH_PRESETS = [
	{
		"family": "seek",
		"kind": "sink-warp",
		"effectId": "7548312660304153881",
		"name": "扭曲吸入",
		"resourceId": "7548312660304153881",
		"packageHash": "8036904c4925c6c23fc5bb4f428215c1",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_distortion",
		"secondaryDefault": 0.5,
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiWarp/xshader/shaderLib/shaderGLES/f12d38bdfdd42243373bca2849a9445f.frag",
			"size": 4786,
			"sha256":
				"e2a2846f8d7b505d50bc17913c8f77284f038acf4f0b479a2a7e6f1846192d6b",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiWarp/xshader/shaderLib/shaderGLES/f12d38bdfdd42243373bca2849a9445f.vert",
				"size": 18857,
				"sha256":
					"b50dbfdd693a099a22debae8eaf0262ba39b846cd3cd52a3a38d37b872e71a55",
			},
			{
				"file": "AmazingFeature/effects/LumiWarp/mesh/plane.mesh",
				"size": 473308,
				"sha256":
					"2e33101df6ac0e4ce4b45cf35d5c33fb1807bcc4b70dd14b629efafe31a364b9",
			},
		],
		"textures": [],
	},
	{
		"family": "seek",
		"kind": "ripple-light",
		"effectId": "7648955379115642136",
		"name": "光影波动",
		"resourceId": "7648955379115642136",
		"packageHash": "d73d3c3ad77671660e08e0da1a4c5c03",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_distortion",
				"defaultValue": 0.5,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiWaveWarp/xshader/shaderLib/shaderGLES/54c6c31c799cebd21b74ebda5aa4e58f.frag",
			"size": 12597,
			"sha256":
				"7851d7e97aabb5445e72363d0ac0c3abee40bc9cf23098706fc236be0109de10",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiWaveWarp/xshader/shaderLib/shaderGLES/54c6c31c799cebd21b74ebda5aa4e58f.vert",
				"size": 224,
				"sha256":
					"b182a863fa68e18e922b5e902ca189e05418e3d8b880cffa45ad10a23b23acd9",
			},
		],
		"textures": [],
		"clips": [
			{
				"file": "AmazingFeature/resource/video/huidi.mp4",
				"size": 1043994,
				"sha256":
					"4c3affadae94d4508910eb08430f5f88c017e060586b95ed68dbd21303ddb090",
				"width": 1080,
				"height": 1080,
				"frames": 90,
				"fps": 30.0,
				"packed": false,
			},
		],
	},
	{
		"family": "seek",
		"kind": "jvc-neon",
		"effectId": "7399495914307603746",
		"name": "JVC",
		"resourceId": "7102302420310430215",
		"packageHash": "80b97caf40652bc5a5afba562723c452",
		"category": "39264",
		"vip": false,
		"slider": "effects_adjust_color",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.35,
		"extraControls": [
			{
				"key": "effects_adjust_filter",
				"defaultValue": 0.9,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/5d1edcd088b415b4bbbdf088659eb13e/shaderGLES/c243765649ef1a4ca241a321cb099fa6.frag",
			"size": 1450,
			"sha256":
				"4ae774469da0cbc97d20054cb3c86698623934b02e907150364336524c6f31de",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/ca4cac93b9ec9a0ee0a98fbfb31b6d48/shaderGLES/82fd0f69e619c8093ec1bb1ed7be9be8.frag",
				"size": 707,
				"sha256":
					"26b78d8f54b274d6e2f73aa46bc709ac2211aad0c1e0ac88092616101ad2ad67",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/8faa5e14d329bfe2201149440b73b771/shaderGLES/68d9b8995569804c4a8527a6809af066.frag",
				"size": 2285,
				"sha256":
					"59c57f32ddf1c5e552c4e26ad546be98352102c7117e731078fbc5e0d2d8c050",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/5d1edcd088b415b4bbbdf088659eb13e/shaderGLES/c243765649ef1a4ca241a321cb099fa6.vert",
				"size": 843,
				"sha256":
					"dbe2b21a92aba7e35dceb5c1dffe4ff19c3ae887c593d783824869460dd22cac",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/ca4cac93b9ec9a0ee0a98fbfb31b6d48/shaderGLES/82fd0f69e619c8093ec1bb1ed7be9be8.vert",
				"size": 1075,
				"sha256":
					"0496ea8d1bf0fc931c55edfdd8b1865ef88ca82a654bf35da71f38dc7a1bd89f",
			},
		],
		"textures": [
			{
				"name": "newfilter.png",
				"file": "AmazingFeature/image/newfilter.png",
				"size": 278539,
				"sha256":
					"abaa44a8a90f17e7ce8cd7114cafc5f28d25377d5dc40bf9a0ebb46a472b96be",
				"width": 512,
				"height": 512,
			},
		],
	},
] as const;
