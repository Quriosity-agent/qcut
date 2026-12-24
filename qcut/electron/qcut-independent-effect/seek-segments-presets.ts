export const SEEK_SEGMENTS_PRESETS = [
	{
		"family": "seek",
		"kind": "iris-focus",
		"effectId": "7399491323343998208",
		"name": "变清晰",
		"defaultDurationMs": 1470,
		"resourceId": "6719658716750156291",
		"packageHash": "fb5c40ab533a4882e67fd98608678748",
		"category": "7728",
		"vip": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_blur",
		"secondaryDefault": 0.25,
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/2c5f479df96c733e5cf90001870dc146/shaderGLES/73cc6e056e6b2367d2bb19edcfaa50df.frag",
			"size": 884,
			"sha256":
				"0b188f85a7e797d4797073ac4789f53e9f7df9c1d640eb926954a7eca81f8875",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/2dbbdb2b7f876719e7b2fa4f04d0af03/shaderGLES/51888794a3fa967de2fb5cc31f285634.frag",
				"size": 305,
				"sha256":
					"35230f55f393a11983b2b6bff595bc3f4ff8eb48e1f93f19bc60e5625103bc7d",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/2c4880820b702ce73f136da8c285080d/shaderGLES/d81693ab5bc0bdbde015ff5f7cf62d39.frag",
				"size": 12660,
				"sha256":
					"51b63123a07dda7809e7ccaad78d8f59b2bc400e6b7fe790aeb04965d96a19e0",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/2c5f479df96c733e5cf90001870dc146/shaderGLES/73cc6e056e6b2367d2bb19edcfaa50df.vert",
				"size": 1620,
				"sha256":
					"6f51dc3e939b1b06e6a16f997eb972689af6b874bd4c2ef62a23ff5eb89f9607",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/2dbbdb2b7f876719e7b2fa4f04d0af03/shaderGLES/51888794a3fa967de2fb5cc31f285634.vert",
				"size": 819,
				"sha256":
					"08d4a59131f732c3bf87a0563cee81c3eaf698534e6da1dbff1161d5b6aa0aec",
			},
		],
		"textures": [],
		"streams": [
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/image",
						"prefix": "clipname1_",
						"frames": 23,
						"width": 500,
						"height": 889,
						"size": 62209,
						"sha256":
							"79edc44e538cac98208337c3955911e23c0f0bbe5b1c0dbf9d0eda54115d1241",
						"digits": 3,
					},
				],
				"paletteAlpha": true,
				"hold": true,
			},
		],
	},
	{
		"family": "seek",
		"kind": "impact-burst",
		"effectId": "7399497679287454991",
		"name": "击中",
		"resourceId": "7008009586581967397",
		"packageHash": "72c7b77342574c7e37018c415374aa10",
		"category": "34204",
		"vip": false,
		"slider": "effects_adjust_color",
		"defaultValue": 1,
		"fragment": {
			"file":
				"cleanAvatar3D/Library/ShaderData/1f24e07513a3b60f9d220597ac71baa4/shaderGLES/ae1a2cb494aab4b093fbb6099a29e451.frag",
			"size": 9958,
			"sha256":
				"207c457b62e7a19d8d01f681c1523d600ffae5a3754c77f0e708054b243f16c7",
		},
		"stages": [
			{
				"file":
					"cleanAvatar3D/Library/ShaderData/b2f02fcd5ae7bddb9888b91e4b187761/shaderGLES/4a4f9f04ed5d4975e7aea84704454207.frag",
				"size": 670,
				"sha256":
					"719fb7292791b479187000c6e16413025b3c78e32ed6e32cb0e2220e1a926bda",
			},
		],
		"textures": [],
		"streams": [
			{
				"fps": 16,
				"strips": [
					{
						"directory": "cleanAvatar3D/seq/9-gc_2",
						"prefix": "9-gc_",
						"frames": 18,
						"width": 540,
						"height": 960,
						"size": 279801,
						"sha256":
							"e3d7fd60ef18e4e56a5a4d6f23557efced8362984992ee2f1ed85ca5d3ce52f5",
						"digits": 5,
						"startIndex": 274,
					},
				],
				"paletteAlpha": true,
			},
		],
	},
] as const;
