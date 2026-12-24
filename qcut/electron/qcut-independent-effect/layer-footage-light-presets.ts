export const FOOTAGE_LIGHT_PRESETS = [
	{
		"family": "seek",
		"kind": "stacked-shutter",
		"effectId": "7579901138632248585",
		"name": "快门截图",
		"resourceId": "7579901138632248585",
		"packageHash": "3ff847803a84313e3576b222a661460a",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiRoughEdge/xshader/shaderLib/shaderGLES/d394df04c89e675fdfe146b34dddcf1f.frag",
			"size": 2019,
			"sha256":
				"3867fadb5f3d53882b7df0129ec6f8827267ddc89bc6e732af25a97d24917611",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiRoughEdge/xshader/shaderLib/shaderGLES/c02eb4adbfb68af021e27a083364184e.frag",
				"size": 2019,
				"sha256":
					"60c0d4d212f65f290cc690512158fe73eb4b9354234576bfd4984a8fc5199072",
			},
			{
				"file":
					"AmazingFeature/effects/LumiRoughEdge/xshader/shaderLib/shaderGLES/2ef3cf45ad47a5b3df4efd237c995c58.frag",
				"size": 6484,
				"sha256":
					"c2e210b44422b03b69e258b4e9776c352658dc995802af82a8d4452594f78d71",
			},
		],
		"textures": [],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 14845,
			"sha256":
				"2dc6a8f32f03befb0c507d0dbe2f21bdb3121d6cf4e3b597c0cbe3ad4921247b",
		},
		"clips": [
			{
				"file": "AmazingFeature/resource/video/2222.mp4",
				"size": 103335,
				"sha256":
					"662a80f2e813d3097ec6d4e469e5f18c8e6c764c6ed425a41a1e1e10562bae90",
				"width": 2160,
				"height": 1080,
				"frames": 90,
				"fps": 30.0,
				"packed": true,
			},
		],
	},
	{
		"family": "seek",
		"kind": "rising-beams",
		"effectId": "7651846730346122520",
		"name": "向上光束",
		"resourceId": "7651846730346122520",
		"packageHash": "0e7d05e50539ac446f293876326b3e2f",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_color",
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
		],
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiGaussianBlur/xshader/shaderLib/shaderGLES/fb87d49c516c36d90d1c3bd5cd8dfdc4.frag",
			"size": 4153,
			"sha256":
				"44c9b16e34754437997911f28b52bb2e5013e08cae27f0f8edbba2704ad0ec08",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiGaussianBlur/xshader/shaderLib/shaderGLES/3cdb1c4f5b7f78cd677e4d9e4208c2f6.frag",
				"size": 4189,
				"sha256":
					"e29ce68714d322f2caedddba9cab45e4e04f228da584af8273fb26e1d15dc9c7",
			},
			{
				"file":
					"AmazingFeature/effects/LumiTritone/xshader/shaderLib/shaderGLES/34e0d21ce57121217786d95a4ea964cb.frag",
				"size": 1503,
				"sha256":
					"5d4c5f6b7f65271ea754303257c6e314e202ca32c91f7273dcf79c3f2407bc00",
			},
		],
		"textures": [],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 33128,
			"sha256":
				"fd613373eeaf3857c575ad37e5ad086176b9a792fb55f551119ae77b91339674",
		},
		"clips": [
			{
				"file": "AmazingFeature/resource/video/11.mp4",
				"size": 1792382,
				"sha256":
					"40dbb9e5fc98d9893270731d7da9589ad426eb31acfdf80f36f4064ee27989a0",
				"width": 1024,
				"height": 512,
				"frames": 120,
				"fps": 30.0,
				"packed": true,
			},
			{
				"file": "AmazingFeature/resource/video/169.mp4",
				"size": 2217054,
				"sha256":
					"5f689fe2a8887b4a82570fa78f70c30fdb969b3eb87492ee21d4f5750d6d70b3",
				"width": 1280,
				"height": 360,
				"frames": 120,
				"fps": 30.0,
				"packed": true,
			},
			{
				"file": "AmazingFeature/resource/video/34.mp4",
				"size": 1693134,
				"sha256":
					"8fc5515cd6151caf4cd872ed8ae9260b1501ee131d3e10123eed915e6fbbaf13",
				"width": 768,
				"height": 512,
				"frames": 120,
				"fps": 30.0,
				"packed": true,
			},
			{
				"file": "AmazingFeature/resource/video/43.mp4",
				"size": 1697739,
				"sha256":
					"613fca152cafb7eb4330ea578de9056f22642fcab130ca4934681e8176928e8c",
				"width": 1024,
				"height": 384,
				"frames": 120,
				"fps": 30.0,
				"packed": true,
			},
			{
				"file": "AmazingFeature/resource/video/916.mp4",
				"size": 2256354,
				"sha256":
					"84b08e235759db4cc4f21209304d2c0fbee9f6b3b66d6a82bd483dbba733f79b",
				"width": 720,
				"height": 640,
				"frames": 120,
				"fps": 30.0,
				"packed": true,
			},
		],
	},
	{
		"family": "seek",
		"kind": "forest-glow",
		"effectId": "7660145513831943448",
		"name": "绿叶星光",
		"resourceId": "7660145513831943448",
		"packageHash": "3b3f36ca4a4ac8bec8d1466c4308d9c5",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_luminance",
		"secondaryDefault": 0.5,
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
		],
		"textures": [],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 14007,
			"sha256":
				"48d8ad320aa4ba15a6fd5da8346a170cd6c45f7bfba0e9330d00a81a02ff5465",
		},
		"clips": [
			{
				"file": "AmazingFeature/resource/video/deco2.mp4",
				"size": 395445,
				"sha256":
					"4c487d26f43a5131827f81d90f74688b633a1b139874bdc310bdf1fba0b24133",
				"width": 540,
				"height": 540,
				"frames": 75,
				"fps": 25.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/deco3.mp4",
				"size": 2279831,
				"sha256":
					"bf95d4eae8e47e61eda073ffc6d96c9f4dffcc80e3461cad825bb3b49c0e5a42",
				"width": 1080,
				"height": 540,
				"frames": 75,
				"fps": 25.0,
				"packed": true,
			},
		],
	},
	{
		"family": "seek",
		"kind": "firefly-glow",
		"effectId": "7655740410819644696",
		"name": "夏夜萤火虫",
		"resourceId": "7655740410819644696",
		"packageHash": "f89a36a06db93625da0d6a877c3630e8",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.5,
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
					"AmazingFeature/effects/LumiExposure/xshader/shaderLib/shaderGLES/67c37d63b6641470e23746fa4ea19d70.frag",
				"size": 1584,
				"sha256":
					"fc454c49d1062b25b97d24ff533183c95542b70c9aa4f9d77ca4bf217b008658",
			},
			{
				"file":
					"AmazingFeature/effects/LumiSaturation/xshader/shaderLib/shaderGLES/e2647663d9a4d2e4272be5df1b56c8c3.frag",
				"size": 606,
				"sha256":
					"774ebaf8b2b3191ee66deda1fa3824d51f95eb1579727b25d8f42cd36c7321d1",
			},
		],
		"textures": [],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 9006,
			"sha256":
				"887668569a393c297cc5c3b08925f85a0d92d021864a843cf31c383480699ae3",
		},
		"clips": [
			{
				"file": "AmazingFeature/resource/video/111.mp4",
				"size": 2936723,
				"sha256":
					"185b16afa08eca27ad1fb5609d1a30b72517f80e00a53edf828150e0ca3a6865",
				"width": 1792,
				"height": 896,
				"frames": 90,
				"fps": 30.0,
				"packed": true,
			},
		],
	},
] as const;
