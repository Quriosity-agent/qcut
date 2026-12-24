export const LAYER_CARDS_GLOW_PRESETS = [
	{
		"family": "seek",
		"kind": "flash-halo",
		"effectId": "7509120875921231129",
		"name": "闪烁曝光",
		"resourceId": "7509120875921231129",
		"packageHash": "eda128aa1caff5154541691b2a3f34f2",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiDeepGlow/xshader/shaderLib/shaderGLES/13800300ce6536946b7fdd98853c3b1f.frag",
			"size": 1888,
			"sha256":
				"ce49c6a4af4dbeaa757880fe8ba6cfb7c01ea0f635368a0d0eb86495d9986bd2",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiDeepGlow/xshader/shaderLib/shaderGLES/d630b467c9c76a1fc777289222aff54c.frag",
				"size": 171,
				"sha256":
					"1e8215c1e197daa5b1dfbee6c8c3a258a927a98a038a8fe47ed8d7a26b6ebbd7",
			},
			{
				"file":
					"AmazingFeature/effects/LumiDeepGlow/xshader/shaderLib/shaderGLES/da15aed9393f7f1b6fb4709e5716d506.frag",
				"size": 1997,
				"sha256":
					"0102bba6e521d23a43bfb2bd3bb5c974d01bf1e09fed5d0f880387ca4a136b50",
			},
			{
				"file":
					"AmazingFeature/effects/LumiDeepGlow/xshader/shaderLib/shaderGLES/bcd274e176189c4bcab99dcb2698eabb.frag",
				"size": 2609,
				"sha256":
					"67c0e539ed99090d9a1250b7a58fbf0c92b6da927ad5ad6f629a415d8e22cfdb",
			},
			{
				"file":
					"AmazingFeature/effects/LumiDeepGlow/xshader/shaderLib/shaderGLES/7efa3cf07a534da7dd862d7c394d71af.frag",
				"size": 3666,
				"sha256":
					"e6efe126d1e2da4ee02ca3da2aec2a7bd28aeebedc7f73ff2beb318cfb425d15",
			},
			{
				"file":
					"AmazingFeature/effects/LumiLayer/xshader/shaderLib/shaderGLES/311011f458f3dd960d75dc31e1ae2f74.frag",
				"size": 43233,
				"sha256":
					"046d08e29661630421ed8791452b73cec9460225ce784cf1e3ff462b6b39a9a1",
			},
		],
		"textures": [],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 10724,
			"sha256":
				"a36731463085d32e5da2ec182440bf35786351470f5ef30b9ee5a9e4536f2b5b",
		},
	},
	{
		"family": "seek",
		"kind": "spring-halo",
		"effectId": "7399495847752387855",
		"name": "弹震运镜",
		"resourceId": "7392137368624435752",
		"packageHash": "6fc51e64d824504cbd69174aa19e51f8",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_luminance",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 0.66666666666667,
			},
			{
				"key": "effects_adjust_blur",
				"defaultValue": 0.5,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/97a379ea7f24558f1c139d37250e63fe/shaderGLES/c5f5212c07b1d734601a31dbf17dd1f7.frag",
			"size": 43233,
			"sha256":
				"046d08e29661630421ed8791452b73cec9460225ce784cf1e3ff462b6b39a9a1",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/d139287b3653901da9a6e5d6dcf6c2b8/shaderGLES/124030ec616e1a930eafb1817c29b64e.frag",
				"size": 2510,
				"sha256":
					"3df55fb813cfcd68905adf65575209a0538617f66c1a399a76f9ae0434714691",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/7392d4997e0b9a1c33fb7e1fc18f4086/shaderGLES/2326728609cc0bf603ff60702ceface7.frag",
				"size": 2061,
				"sha256":
					"2f9cb37b25650c067f784a9a29ffa4459c33e9f65cec8f16d44bda57f88b2159",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/a4f9e2a9c1fff4d57ad5081eccf655f1/shaderGLES/427d59566062cb42b1a5b198a57be138.frag",
				"size": 2061,
				"sha256":
					"8f7bd73eb94d29ee4da7f95a2734650f6fcd8ab45534e51b7e71fd4731f94ded",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/e44251a5d722ce24e021802bde6edaaa/shaderGLES/3e25e4155b211036be3c528f9508db80.frag",
				"size": 21306,
				"sha256":
					"4e03c0cfe69c392adf2b1391cc8119d8a112966fd09d0e72539c3b87475e73d8",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/d72dcb2453b790807fde7206bfb3f745/shaderGLES/9b01129ebdbeaf4d5b704597507b2d24.frag",
				"size": 1995,
				"sha256":
					"b503e516584e5f609c41d8de9c2c6e06766b9573bc224bd35bafc56ee2f7b8a3",
			},
		],
		"textures": [],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 13951,
			"sha256":
				"e765ecd86e1123e1e7d6de4dada6d7ed0df51f263b33b57a652dd5d335661edf",
		},
	},
	{
		"family": "seek",
		"kind": "anime-halo",
		"effectId": "7450031573962887731",
		"name": "二次元运镜",
		"resourceId": "7450031573962887731",
		"packageHash": "eb9c27e0a6820a5378dfa46271a05a1f",
		"category": "7730",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiMotionBlur2D/shaderLib/shaderGLES/93ab10f0e935e0bc691355370bc4cc5d.frag",
			"size": 5646,
			"sha256":
				"c091fbfed06023300bf8fa93e1714359d75c58b00db2dfefd6fd4ee84d7efdd0",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiBCCGlowOBS/xshader/shaderLib/shaderGLES/293d6f5a9a94d4e5892d2f8968a99f0b.frag",
				"size": 2510,
				"sha256":
					"3df55fb813cfcd68905adf65575209a0538617f66c1a399a76f9ae0434714691",
			},
			{
				"file":
					"AmazingFeature/effects/LumiBCCGlowOBS/xshader/shaderLib/shaderGLES/c94c7a07a0da4a8023816dd0078a1657.frag",
				"size": 2061,
				"sha256":
					"2f9cb37b25650c067f784a9a29ffa4459c33e9f65cec8f16d44bda57f88b2159",
			},
			{
				"file":
					"AmazingFeature/effects/LumiBCCGlowOBS/xshader/shaderLib/shaderGLES/4854f390a866b96321acae596f212a75.frag",
				"size": 2061,
				"sha256":
					"8f7bd73eb94d29ee4da7f95a2734650f6fcd8ab45534e51b7e71fd4731f94ded",
			},
			{
				"file":
					"AmazingFeature/effects/LumiBCCGlowOBS/xshader/shaderLib/shaderGLES/a068bda12b29d552633e491beca8b097.frag",
				"size": 21306,
				"sha256":
					"4e03c0cfe69c392adf2b1391cc8119d8a112966fd09d0e72539c3b87475e73d8",
			},
			{
				"file":
					"AmazingFeature/effects/LumiLayer/xshader/shaderLib/shaderGLES/311011f458f3dd960d75dc31e1ae2f74.frag",
				"size": 43233,
				"sha256":
					"046d08e29661630421ed8791452b73cec9460225ce784cf1e3ff462b6b39a9a1",
			},
		],
		"textures": [],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 8638,
			"sha256":
				"45641bcfd36f28cdfce4017ac07c5baceebc127e458b2348e3552e852583c87d",
		},
	},
] as const;
