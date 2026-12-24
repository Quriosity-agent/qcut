export const LAYER_TOGGLE_PRESETS = [
	{
		"family": "seek",
		"kind": "fullscreen-switch",
		"effectId": "7488690583805037848",
		"name": "全屏切换",
		"resourceId": "7488690583805037848",
		"packageHash": "ed865438956ad4b4aa6be3e197eef4fd",
		"category": "38510",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiAnimSeqLoadAndCrop/xshader/shaderLib/shaderGLES/eade43c2f1bac03288c074b3071433fe.frag",
			"size": 3694,
			"sha256":
				"c6234921ff63b614de29afe2fbe8e873b1997b1fa50b88b32147246331961de7",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiGlow/xshader/shaderLib/shaderGLES/1fff9a561c1c78ce00d1571714def40b.frag",
				"size": 1979,
				"sha256":
					"be634fa13d62d68621c6c81f3fdb9ab2c7153db8d04ebebeb0fceb938fdec440",
			},
			{
				"file":
					"AmazingFeature/effects/LumiGlow/xshader/shaderLib/shaderGLES/0afaff39c4fbcf67cf93506e6c5d8161.frag",
				"size": 1327,
				"sha256":
					"c96f5070e2618437861cf0b73711aeb738578017640e575b654533c770e753f6",
			},
			{
				"file":
					"AmazingFeature/effects/LumiGlow/xshader/shaderLib/shaderGLES/2a90da86f8f39a6a9e1dcf18e78c3ae2.frag",
				"size": 1327,
				"sha256":
					"3282ec1a576c3c6188c8d516a2ad5ad44da28e1ba455bac0a03232dfce91bbad",
			},
			{
				"file":
					"AmazingFeature/effects/LumiGlow/xshader/shaderLib/shaderGLES/1b60372d7d6bffbbf8a08af1ae916cc3.frag",
				"size": 4826,
				"sha256":
					"165faca00364d817d89bce93540601bc90646a4376575d69733c25870424295f",
			},
			{
				"file":
					"AmazingFeature/effects/LumiDirectionalBlurs/xshader/shaderLib/shaderGLES/055a9fb689e266e9355cbb5563ef4324.frag",
				"size": 4385,
				"sha256":
					"1da1713995197fd367ceac1eda967822e8589558e1486d99017ea2e264f98d11",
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
			"size": 21796,
			"sha256":
				"2dfeeed5fe805148939c4d8738f5292b51b1af9c6442ee1708c31cae9798e488",
		},
		"streams": [
			{
				"fps": 25,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/zhezhao2",
						"prefix": "zhezhao2_",
						"frames": 75,
						"width": 360,
						"height": 640,
						"size": 139716,
						"sha256":
							"d3b6803175c54861d378954b05fb0f6271abe503c3196a2dbc7bb2c600423a72",
						"digits": 5,
					},
				],
				"rgbaAlpha": true,
			},
			{
				"fps": 25,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/anniu",
						"prefix": "anniu_",
						"frames": 50,
						"width": 540,
						"height": 960,
						"size": 358806,
						"sha256":
							"31c0b5af8bcbba244affb4e2a80bdd775c30f828d590891418d2a65405a6fa6d",
						"digits": 5,
					},
				],
				"rgbaAlpha": true,
			},
		],
	},
] as const;
