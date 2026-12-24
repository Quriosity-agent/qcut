export const SEEK_RIPPLE_PRESETS = [
	{
		"family": "seek",
		"kind": "ripple-smear",
		"effectId": "7399496511660297487",
		"name": "扭曲模糊",
		"resourceId": "7210652297754317367",
		"packageHash": "7d0c061c0475fe23c7da7a5ffa42cc1e",
		"category": "7730",
		"vip": true,
		"slider": "effects_adjust_blur",
		"defaultValue": 1,
		"secondarySlider": "effects_adjust_vertical_chromatic",
		"secondaryDefault": 1,
		"extraControls": [
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.454545454545,
			},
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 1,
			},
			{
				"key": "effects_adjust_luminance",
				"defaultValue": 1,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/eb6d4bf842edd8ed124eef14933f670b/shaderGLES/cf56261d865e58d4c2715d41c761e6c1.frag",
			"size": 588,
			"sha256":
				"c743b37d9044655509cd1f3f68068b8ddcf50ad5397c3023500f4de89275fba6",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/453be903a5c371b1dcb7e5a963dc043b/shaderGLES/51539048454be738ab5b279d8796ac0a.frag",
				"size": 345,
				"sha256":
					"bf47d48957503afd036f1c31ff825a97c21d2a403b1d7caf19bb0569bfa34104",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/6050f61121db33678be2d23b0ff0735e/shaderGLES/0d8e903acc21a32d2e43a70f0cf4cc0c.frag",
				"size": 965,
				"sha256":
					"d5865fec0fa2562d8e43d1af5c8cb810f11af05ba766d79e387fa0b17e9a026d",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/0ba42e49925dae994ecb399ef748ff7c/shaderGLES/abe1645aa51092118481f101789e18cf.frag",
				"size": 467,
				"sha256":
					"0c9de0f0677e170e71076abe8affcce91168fa61831725418ebfc6d3aeed562f",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/61293742bdb37b8a01cbe7055af8727c/shaderGLES/359526a859d4762d4c8bd107bd3765f2.frag",
				"size": 127,
				"sha256":
					"7a27a4bbef000e4ae554fe2ec0a59fcb6b73637154cd0029ad65b791051b7373",
			},
			{
				"file":
					"AmazingFeature_light/Library/ShaderData/c19930a838be30687939513c8a6a0874/shaderGLES/5c150123f81a22d6c6f69367b4e5f4b2.frag",
				"size": 297,
				"sha256":
					"e449ecc5528d252d9821d9f89720527f8618fcd0435357cb66fa9cf4205193d4",
			},
			{
				"file":
					"AmazingFeature_light/Library/ShaderData/02487f145fec1690a98834f7095c8c9b/shaderGLES/44acf18cc1d4df9787fb215fabace9f5.frag",
				"size": 357,
				"sha256":
					"ab7a6c0f5d75b0e925d94cf54f4122951ffdfbd8b7b94c65635cb38c188bcc22",
			},
			{
				"file":
					"AmazingFeature_light/Library/ShaderData/4493623b519c28d93d2cbc854e9ce887/shaderGLES/73f2ed4104601c422a638813fee90ebf.frag",
				"size": 731,
				"sha256":
					"04e2bda843953efdba59d8e2c04718ba52554956e545a1d61a43410aad793606",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/eb6d4bf842edd8ed124eef14933f670b/shaderGLES/cf56261d865e58d4c2715d41c761e6c1.vert",
				"size": 950,
				"sha256":
					"67bc34b7822329449b8eee93a6395b3a809fc4cc4e22fd501061462353f5599f",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/453be903a5c371b1dcb7e5a963dc043b/shaderGLES/51539048454be738ab5b279d8796ac0a.vert",
				"size": 452,
				"sha256":
					"9a37693169655f04e935c13bd1a3f158d244110666d70430a141285366f95bdd",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/61293742bdb37b8a01cbe7055af8727c/shaderGLES/359526a859d4762d4c8bd107bd3765f2.vert",
				"size": 259,
				"sha256":
					"aa20abed2a7c85b0556f6940027e9d94eabf1eb98cfd2e15c6bd26da8e434ff1",
			},
			{
				"file":
					"AmazingFeature_light/Library/ShaderData/c19930a838be30687939513c8a6a0874/shaderGLES/5c150123f81a22d6c6f69367b4e5f4b2.vert",
				"size": 797,
				"sha256":
					"b2bc864394869ab0b1beb27daa13bd971ba3b3652cece94944344478160ebed0",
			},
			{
				"file":
					"AmazingFeature_light/Library/ShaderData/4493623b519c28d93d2cbc854e9ce887/shaderGLES/73f2ed4104601c422a638813fee90ebf.vert",
				"size": 926,
				"sha256":
					"f647c4b6d00ad7249aea3cf400913df6cc624ef5d1f6cf56acec523cda1807a4",
			},
			{
				"file": "AmazingFeature_light/lua/SeekModeScript.lua",
				"size": 12502,
				"sha256":
					"e36c8f8614e6c8d7e8358d6c16e0e223b9c6c43c7cb6ec96bf4ab0b065fa9621",
			},
		],
		"textures": [],
		"animation": {
			"file": "AmazingFeature/lua/SeekModeScript.lua",
			"size": 22396,
			"sha256":
				"ad54cb8fbcc973e6d1419bfa45ece86ad125f28c08fe7964939ac82e252aa95d",
		},
		"streams": [
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/seq/hecheng1",
						"prefix": "hecheng1_",
						"frames": 35,
						"width": 600,
						"height": 600,
						"size": 604156,
						"sha256":
							"ae7bec3321dd6960ed34ed0f2d310121a139a10d32f1d99b85ce29c6d855cb1a",
						"digits": 5,
					},
				],
			},
		],
	},
] as const;
