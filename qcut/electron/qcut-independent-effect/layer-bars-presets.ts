export const LAYER_BARS_PRESETS = [
	{
		"family": "seek",
		"kind": "bar-curtain",
		"effectId": "7399494787713322240",
		"name": "横条开幕",
		"resourceId": "7381442168759521792",
		"packageHash": "47d73c145932d06a6e4355d38eb06414",
		"category": "7728",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.66666666666667,
		"secondarySlider": "effects_adjust_luminance",
		"secondaryDefault": 0.55,
		"extraControls": [
			{
				"key": "effects_adjust_blur",
				"defaultValue": 0.5,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/367410cb294b9615902f3a601b49174e/shaderGLES/68e2f9f8c553fbd3363c998469f0261d.frag",
			"size": 5646,
			"sha256":
				"c091fbfed06023300bf8fa93e1714359d75c58b00db2dfefd6fd4ee84d7efdd0",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/4fc87f3e082729a52f3bf66277a009af/shaderGLES/c4cefe5598da2c96b69335a88246e9de.frag",
				"size": 4385,
				"sha256":
					"1da1713995197fd367ceac1eda967822e8589558e1486d99017ea2e264f98d11",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/4f53f5383f4e82df757d0c5e70dc589f/shaderGLES/81a6a1f97e69ac72361969915de8fd2a.frag",
				"size": 1584,
				"sha256":
					"fc454c49d1062b25b97d24ff533183c95542b70c9aa4f9d77ca4bf217b008658",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/fbaa3cfe550a118a7e9c58a895d54617/shaderGLES/4794aca0e982b42a8ade5e3e4b3487cd.frag",
				"size": 1924,
				"sha256":
					"8eaae3a06ee14fce875728e1d314fc2ab3965ccdce878000c39da4e0bfbb3d5e",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/2a6730b33ab97b6e3fb42afb237a1ef1/shaderGLES/032f5c2eb92864fa2632916cbc846032.frag",
				"size": 1923,
				"sha256":
					"13770734e6ff48812befa84bb9f055787086df1a1cefa493393052f9a42644f2",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/8eedb98e7413513b74bf787f2fc95b4c/shaderGLES/9b096c1e0e0f6363790bc3ae33a74d9b.frag",
				"size": 3023,
				"sha256":
					"c7df39a0505f4bc07e708443a4387d08aab676fcdf8fcab878882930d3a074de",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/4b19fc9bf82e9c535da679137eb133b7/shaderGLES/27407840a443a0548e1d45e05ceafe44.frag",
				"size": 163,
				"sha256":
					"e9138520bcf936991ea256d3da8fa266f9d9f092613289513e6f65e7a21bbd2f",
			},
		],
		"textures": [],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 25908,
			"sha256":
				"b0fbb84458e2ec18e8a78ff8af397cad9bec80d7dd86b132bec6f317c7cdd4ff",
		},
		"streams": [
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/MainComp",
						"prefix": "MainComp_",
						"frames": 60,
						"width": 360,
						"height": 640,
						"size": 167206,
						"sha256":
							"75fb3309bf91d4f952252e30c66cea9d4336cb6b277d528f79826c40eaec4614",
						"digits": 5,
					},
				],
				"rgbaAlpha": true,
			},
		],
	},
] as const;
