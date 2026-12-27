export const PORTRAIT_PULSES = [
	{
		"family": "portrait-effect",
		"kind": "portrait-pulse",
		"effectId": "7631454915998567742",
		"name": "故障闪现",
		"resourceId": "7631454915998567742",
		"packageHash": "0924b4bad2418a55f2de086eca0255bb",
		"category": "39654",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"script": {
			"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiExportData.lua"],
			"size": 6281,
			"sha256":
				"c8b6b9595607fd64a4b8263bea1323a00102a87103821934bff312f2a4c77233",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiTurbulentNoise",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"b91232ed444bc89f4dfee8d71e580f0d.frag",
				],
				"size": 8254,
				"sha256":
					"3c643b18ea1f0e95f1964ad9353344da3f1f9092928910fcc8b8ee7dc3bf5e3d",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiTurbulentNoise",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"df6e9fc17c000411f7fce1ee5dfdfe59.frag",
				],
				"size": 183,
				"sha256":
					"cf3be44771d4a382572c6264633e61281797208a003025e7bd8d113d6ff9b14a",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiBoxBlur",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"4ca0832ea0e585045d79e88ffccce9fd.frag",
				],
				"size": 2350,
				"sha256":
					"11fdfef439d076a97b76aeffd43431646a233a826ec87e97468223b28220afc7",
			},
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
					"LumiDisplacementMap",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"c51583c9c5339655d5b0604dfc68eabc.frag",
				],
				"size": 1902,
				"sha256":
					"f03b8813151e4a3470a8db4100aa48a0ba982b9fd40b1bc5043e7e684dc8b4fd",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiSoftGlow",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"b7dd94c79e88030e9e7a71fc42b92d17.frag",
				],
				"size": 3017,
				"sha256":
					"25dd62452063b1724f8c066f24de03feebef82f7c5ef1d49e3c129fa48e799eb",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiSoftGlow",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"0c8060323b87d6925c803844c07aa00c.frag",
				],
				"size": 1346,
				"sha256":
					"56030a38f6dfe5cb1af158aaf2c407a8563da7fad3c16ed7ec5bd9ece2426c00",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiSoftGlow",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"90bd4522df84fe599ccf0f28bf33c613.frag",
				],
				"size": 1499,
				"sha256":
					"a728d86ad82788903bfcd915bb2f1475f8468e8b3bef5f18541f7e00a3b3af4f",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiSoftGlow",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"2330c4862f21d11128f50efd5c826885.frag",
				],
				"size": 881,
				"sha256":
					"5f41893d1138b247aa1d56da712debdb3700a4fe1a325df5fba385b241b63336",
			},
		],
		"short": 360,
		"layout": "glitch",
	},
	{
		"family": "portrait-effect",
		"kind": "portrait-pulse",
		"effectId": "7399494168789142819",
		"name": "微震闪黑",
		"resourceId": "7377721589900513818",
		"packageHash": "45358a651a9772fd78a7c0d6265a06d4",
		"category": "5913750",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_intensity",
		"defaultValue": 0.2,
		"secondarySlider": "effects_adjust_background_animation",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_luminance",
				"defaultValue": 0.2,
			},
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.3,
			},
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiExportData.lua"],
			"size": 98689,
			"sha256":
				"16de74f9ce3f99b607403d03d3225efab96c5138a049c25662dc8d27d9f79b23",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"4d043568e1406661297aaeb0375a0969",
					"shaderGLES",
					"4e3c1dfd5edbe7b741f69ab2f5fa4b82.frag",
				],
				"size": 944,
				"sha256":
					"e9e6399c25bff3cff15e2edc5dffa2042898d2367599f5e8e35c72abb62ed440",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"251e0199e1da71d9505c574d52fe3c56",
					"shaderGLES",
					"114421332d2a582f2d67b8b83bafd94b.frag",
				],
				"size": 3268,
				"sha256":
					"7df9c1046c992a068d7ed1f384dcceaf91857313522f56e7f8fe293594edce4b",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"34e7e7d6cdc59e4a6071a76375ff3e91",
					"shaderGLES",
					"2dc159da8fd9efc627ba06c734fac7a1.frag",
				],
				"size": 3587,
				"sha256":
					"df127bde1a0c220cd74ebf2b5e4faf738ee4f0f3d2b6854f387dc75a6bbe540f",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"6f8f960c5aa06d8919c59daaab6d622e",
					"shaderGLES",
					"48abd425353b4a97f49ba02a76244587.frag",
				],
				"size": 3268,
				"sha256":
					"94838a16b08a98e3ded94c9fd9226a3e7315b6a1fbe97b9728c8d73ad6cf20be",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"fb4c3c40a266f5e927ae63da03192473",
					"shaderGLES",
					"2016ec97ca7af9335c489c48a109c65e.frag",
				],
				"size": 3587,
				"sha256":
					"1fd2c83e1e236a105de6f25b0ab8a9ca51fd3691d8a78c1611e70d33ac09e415",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"357f679463edb75bc8ddf6007593ca84",
					"shaderGLES",
					"8a3716a720084242932fb77629fea0d7.frag",
				],
				"size": 3976,
				"sha256":
					"5d5b74ecac64192b019e7b485561722b49b530785b862bd95881a90657aa7668",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"d107de1ac7eed7b5399fb29846f18c3d",
					"shaderGLES",
					"6c6068db96da89412567488afff75bd1.frag",
				],
				"size": 1191,
				"sha256":
					"4b7804c1532b4175bf7237213005f03fb6c469fb745308255fdcec61ebded652",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"2a8bce3469e470bfcf1d460be64ee2b0",
					"shaderGLES",
					"63ed21a1fc9ed4288ec94464c2f548ac.frag",
				],
				"size": 1584,
				"sha256":
					"fc454c49d1062b25b97d24ff533183c95542b70c9aa4f9d77ca4bf217b008658",
			},
		],
		"short": 128,
		"layout": "tremor",
	},
] as const;
