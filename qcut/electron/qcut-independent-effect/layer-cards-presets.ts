export const LAYER_CARDS_PRESETS = [
	{
		"family": "seek",
		"kind": "opening-cards",
		"effectId": "7435897594070438426",
		"name": "零帧起手",
		"resourceId": "7435897594070438426",
		"packageHash": "d648bf579b3f003ca76c46068faadd70",
		"category": "7730",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiMotionBlur3D/xshader/shaderLib/shaderGLES/7a4852f773efb011d4d4c94f766f187a.frag",
			"size": 7005,
			"sha256":
				"00724e40165da9157fd53a4bbdd23b560b7689d769b3c6ed0de40b5621418272",
		},
		"stages": [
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
		],
		"textures": [],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 10953,
			"sha256":
				"12a3196560a199ce671e81e541d0cb127cc37b248e793e93d255b13b59996909",
		},
	},
	{
		"family": "seek",
		"kind": "cascade-cards",
		"effectId": "7579901337832410395",
		"name": "多屏下滑",
		"resourceId": "7579901337832410395",
		"packageHash": "fe6ced87749307c8e74622d180f7daae",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiMotionBlur3D/xshader/shaderLib/shaderGLES/7a4852f773efb011d4d4c94f766f187a.frag",
			"size": 6879,
			"sha256":
				"2c035b2dc767280f4e9a54c8b7d134a4d076f138532199f7dfb014472bfb7a68",
		},
		"stages": [],
		"textures": [],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 29044,
			"sha256":
				"3cc95468b168737bffa17ea3ea73767dfc24fd51323877107675501810a0d1ae",
		},
	},
	{
		"family": "seek",
		"kind": "shake-lens",
		"effectId": "7547311607878208792",
		"name": "模糊晃动",
		"resourceId": "7547311607878208792",
		"packageHash": "b9dea18710106185eab9a841e1c2a6f5",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.78,
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiRadialBlur/xshader/shaderLib/shaderGLES/078b41396c1521b926ec401d755e6e20.frag",
			"size": 5483,
			"sha256":
				"c8fddd41df189f97a88e639775cfa09c5682e5818be342a53cfc1a6e0b3e8547",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiGeometry/shaderLib/shaderGLES/d5e425f146780b60bc9395010af908ef.frag",
				"size": 917,
				"sha256":
					"0e0ecc7775cdbac4f0b47ec90b2b44ab501bb85de3d460d1d5f279e62b4239b4",
			},
			{
				"file":
					"AmazingFeature/effects/LumiCCLens/MatAndShader/shaderLib/shaderGLES/7f91a6ce8364275d741b7620ad5dcb1e.frag",
				"size": 1702,
				"sha256":
					"41a89ac97f786f4e19ecc1970abd9d1afdcf5debea8b7262c4088dea84c51827",
			},
		],
		"textures": [],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 34173,
			"sha256":
				"94e82055ac992d0883b85e18aefae8fdeba9ae22aae3ebcf0e8993ed70d89f4a",
		},
	},
	{
		"family": "seek",
		"kind": "mirror-plane",
		"effectId": "7414043485189181978",
		"name": "万向镜像",
		"resourceId": "7414043485189181978",
		"packageHash": "defe045bf2db4bee1d1a4ee23a61ce31",
		"category": "7728",
		"vip": true,
		"slider": "effects_adjust_rotate",
		"defaultValue": 0.12,
		"secondarySlider": "effects_adjust_range",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_blur",
				"defaultValue": 0.1,
			},
			{
				"key": "effects_adjust_background_animation",
				"defaultValue": 0.5,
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
				"AmazingFeature/Library/ShaderData/7ff987d0a65dfe02e325a9e46abfb94e/shaderGLES/582501d022ad3c3e20bfe0cf95e66672.frag",
			"size": 1214,
			"sha256":
				"d134bdb78b15303967aab5a875fb08e99f266ebeda405d4825667190d38d9aa1",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/92a05cac6f684d56942d7d61dfa865c4/shaderGLES/f456f3eedc933776d83b488868b7b216.frag",
				"size": 3057,
				"sha256":
					"e1d4faec198cedb550c7e936073ef1d5f2bd8da1f0a49c48aee679e66abf85e8",
			},
		],
		"textures": [],
	},
	{
		"family": "seek",
		"kind": "turbulent-hit",
		"effectId": "7543136000726273304",
		"name": "湍流冲击",
		"resourceId": "7543136000726273304",
		"packageHash": "2d758b0e4b795aa159a64b1f15b6657d",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_distortion",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_blur",
				"defaultValue": 0.5,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiTurbulenceDisplacement/xshader/shaderLib/shaderGLES/69a67bca034123776bcb475661cfc9a8.frag",
			"size": 7570,
			"sha256":
				"89a5b5cce945fec2902ef5d0889178f826153581a7f118a0cb6f51a129a13213",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiTurbulenceDisplacement/xshader/shaderLib/shaderGLES/1604862b8a19b0266f14b1a16302df85.frag",
				"size": 19365,
				"sha256":
					"aff01ca94923fc322511631b8daf151e9b42f8968b022bc87c124668e31471c7",
			},
			{
				"file":
					"AmazingFeature/effects/LumiRadialBlur/xshader/shaderLib/shaderGLES/078b41396c1521b926ec401d755e6e20.frag",
				"size": 5483,
				"sha256":
					"c8fddd41df189f97a88e639775cfa09c5682e5818be342a53cfc1a6e0b3e8547",
			},
		],
		"textures": [],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 3532,
			"sha256":
				"60bb23ac589aecf571aa2d7336b59620f867fea63126aa39b955115f97768e1a",
		},
	},
] as const;
