export const LAYER_FOOTAGE_PRESETS = [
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
	{
		"family": "seek",
		"kind": "glitch-static",
		"effectId": "7510142397133770008",
		"name": "故障干扰",
		"resourceId": "7510142397133770008",
		"packageHash": "e1e0ab6076f359ed97a8cf8571baa458",
		"category": "7731",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_noise",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_horizontal_chromatic",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_vertical_chromatic",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_background_animation",
				"defaultValue": 0.5,
			},
		],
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
					"AmazingFeature/effects/LumiChromaticAberration/xshader/shaderLib/shaderGLES/28ca007346d7379f4aebbb10fc2fa522.frag",
				"size": 513,
				"sha256":
					"bba6e635b5425cddea85146d3616fffc735e337fc1a82a7be5ecf7fab43656b0",
			},
			{
				"file":
					"AmazingFeature/effects/LumiGrain/xshader/shaderLib/shaderGLES/0d3fc0dcc16db2811be4a42932edc626.frag",
				"size": 9648,
				"sha256":
					"f826b5b534034a8349d93ab9619970518958631687b7d63d4808cb69f7a3d4a9",
			},
			{
				"file":
					"AmazingFeature/effects/LumiAnimSeqLoadAndCrop/xshader/shaderLib/shaderGLES/eade43c2f1bac03288c074b3071433fe.frag",
				"size": 3694,
				"sha256":
					"c6234921ff63b614de29afe2fbe8e873b1997b1fa50b88b32147246331961de7",
			},
		],
		"textures": [],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 14795,
			"sha256":
				"c0e6f5f665859bb1af51b730c6b205a044051dc2317e039c86ec8664d96b4f40",
		},
		"clips": [
			{
				"file": "AmazingFeature/resource/video/guzhang.mp4",
				"size": 1161124,
				"sha256":
					"ea4072e390fa5ceed5f00582321e77d433f59a8da4391682e2410b1846006969",
				"width": 1020,
				"height": 510,
				"frames": 72,
				"fps": 24.0,
				"packed": false,
			},
		],
	},
	{
		"family": "seek",
		"kind": "melancholy-snow",
		"effectId": "7533438014983523609",
		"name": "伤感雪花",
		"resourceId": "7533438014983523609",
		"packageHash": "db762fb35c4997f930af7b7663cf7737",
		"category": "7729",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_background_animation",
		"secondaryDefault": 0,
		"extraControls": [
			{
				"key": "effects_adjust_color",
				"defaultValue": 0,
			},
			{
				"key": "effects_adjust_number",
				"defaultValue": 0,
			},
			{
				"key": "effects_adjust_size",
				"defaultValue": 0,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiTone/xshader/shaderLib/shaderGLES/af7fb72a53674065adbc18453524652c.frag",
			"size": 688,
			"sha256":
				"e0e41d206f6873c4223648b60f920d4c2981585715a041ab135fa805a47a16e0",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiTemperatureTone/xshader/shaderLib/shaderGLES/f6f986ea59ba02168b51f0f14e3b21b4.frag",
				"size": 457,
				"sha256":
					"6c71667cd99dfa654e4f7cd53723fb3858429666ee73156b7595e4f0bc17d2b8",
			},
			{
				"file":
					"AmazingFeature/effects/LumiVignette/xshader/shaderLib/shaderGLES/8d61270c6971f6c34fee40bbc22715eb.frag",
				"size": 4965,
				"sha256":
					"c76f19765287b8b7ea4ccde784a6e666679d05dbd1e3a5e32abeb98de9a195ef",
			},
			{
				"file":
					"AmazingFeature/effects/LumiBrightness/xshader/shaderLib/shaderGLES/e787ef5473113ce6d76b810cb801dfea.frag",
				"size": 743,
				"sha256":
					"94d8e0cf2eb5402b62e26ff493e11f9f610511d38aa9d9401b672805ce32a2bf",
			},
		],
		"textures": [],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 21941,
			"sha256":
				"5285f0fa23d8138c4d9e9046d6986e98343eb1828ad4ec62cdc89a4e74f6a86e",
		},
		"clips": [
			{
				"file": "AmazingFeature/resource/video/G.mp4",
				"size": 305687,
				"sha256":
					"d24781b4ff961c5826dff7c9ee82e4309dcd55572f6e00218bf04e2e7f819b6c",
				"width": 500,
				"height": 500,
				"frames": 90,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/ONE_DA_1.mp4",
				"size": 3746165,
				"sha256":
					"81e76d95051edbd3d8f250c4cd4f35fd5647b2b365c7a7dacbf66ccdfb73ca70",
				"width": 500,
				"height": 500,
				"frames": 450,
				"fps": 29.97002997002997,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/Twe_XIAO.mp4",
				"size": 3777807,
				"sha256":
					"009f6a00611a5cbc3689f65aada948e8ea5f95c8458cf8b9e20273eb02804485",
				"width": 500,
				"height": 500,
				"frames": 450,
				"fps": 29.97002997002997,
				"packed": false,
			},
		],
	},
	{
		"family": "seek",
		"kind": "banana-rain",
		"effectId": "7645232574905748760",
		"name": "雨打芭蕉",
		"resourceId": "7645232574905748760",
		"packageHash": "628aab5aace7961d91731f0bf9da7211",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 1,
		"extraControls": [
			{
				"key": "effects_adjust_background_animation",
				"defaultValue": 1,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiDropShadow/xshader/shaderLib/shaderGLES/3a4c2ecfda72b27056295ae5f67c3d57.frag",
			"size": 828,
			"sha256":
				"e1b46384bcc0870ff00b261befdaddcb4d327d8f853aef6811d7d1f8e29e75a0",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiDropShadow/xshader/shaderLib/shaderGLES/0359cd355f216772ea59de935179c22b.frag",
				"size": 1907,
				"sha256":
					"683afd6c86d1631b74f7dee2e21a060ee2ad60e2f7ff8b12110d86167b3c852e",
			},
			{
				"file":
					"AmazingFeature/effects/LumiDropShadow/xshader/shaderLib/shaderGLES/cd574ffebb75f6bda1fc53d91bb6b9c5.frag",
				"size": 1507,
				"sha256":
					"4e15483188c56b02c50b1352c4a9fc0af69d6da5458fddb93a9a73da8f7007c7",
			},
			{
				"file":
					"AmazingFeature/effects/LumiLightSensation/xshader/shaderLib/shaderGLES/0f22191ba9332b4f79bdd72bb04738c8.frag",
				"size": 1549,
				"sha256":
					"336cada7cc74e4a97ee5d72386463aef4e19e2096a53183904638a062ec8c7f4",
			},
			{
				"file":
					"AmazingFeature/effects/LumiUnmult/xshader/shaderLib/shaderGLES/5c6088911296a76ef4d7ceb3d159e845.frag",
				"size": 541,
				"sha256":
					"1e4371bbc49cba858b26a345d9107157adeaa7cc7a5825315f666a3af76a7a3a",
			},
		],
		"textures": [
			{
				"name": "defaultMask.png",
				"file": "AmazingFeature/effects/LumiDropShadow/image/defaultMask.png",
				"size": 2879,
				"sha256":
					"5c612000f9a22c4ae5a297121ff1205e8ff6696c361ae5bdf6a4a0e6da8be6ea",
				"width": 64,
				"height": 64,
			},
			{
				"name": "lightSensation_max.png",
				"file":
					"AmazingFeature/effects/LumiLightSensation/image/lightSensation_max.png",
				"size": 22190,
				"sha256":
					"229205389beae841f133e2cc9e524ed7949c3a5ab29240ecadb234238a87138a",
				"width": 289,
				"height": 17,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 25430,
			"sha256":
				"8e69f8eea70545aa9a3ad630d5fdd84798aa32c496ae488bca86df2bbe650b9a",
		},
		"clips": [
			{
				"file": "AmazingFeature/resource/video/bajiao05.mp4",
				"size": 3365878,
				"sha256":
					"60cfac01f3dbb13c6e5df71987892b161241f82a317016ed78049075311609b3",
				"width": 400,
				"height": 710,
				"frames": 76,
				"fps": 25.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/xiayu04.mp4",
				"size": 3175091,
				"sha256":
					"861c10ee44a13ad84c41c4c521c34b1f31bd2d11474bcfc805a658fc0537e43e",
				"width": 910,
				"height": 512,
				"frames": 76,
				"fps": 25.0,
				"packed": false,
			},
		],
	},
	{
		"family": "seek",
		"kind": "sunlit-door",
		"effectId": "7533177939056430361",
		"name": "开门阳光",
		"resourceId": "7533177939056430361",
		"packageHash": "473e39bf252f5b572d2cb318aa5cf301",
		"category": "7729",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.5,
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiSoftGlow/xshader/shaderLib/shaderGLES/b7dd94c79e88030e9e7a71fc42b92d17.frag",
			"size": 3017,
			"sha256":
				"25dd62452063b1724f8c066f24de03feebef82f7c5ef1d49e3c129fa48e799eb",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiSoftGlow/xshader/shaderLib/shaderGLES/0c8060323b87d6925c803844c07aa00c.frag",
				"size": 1346,
				"sha256":
					"56030a38f6dfe5cb1af158aaf2c407a8563da7fad3c16ed7ec5bd9ece2426c00",
			},
			{
				"file":
					"AmazingFeature/effects/LumiSoftGlow/xshader/shaderLib/shaderGLES/90bd4522df84fe599ccf0f28bf33c613.frag",
				"size": 1499,
				"sha256":
					"a728d86ad82788903bfcd915bb2f1475f8468e8b3bef5f18541f7e00a3b3af4f",
			},
			{
				"file":
					"AmazingFeature/effects/LumiSoftGlow/xshader/shaderLib/shaderGLES/2330c4862f21d11128f50efd5c826885.frag",
				"size": 881,
				"sha256":
					"5f41893d1138b247aa1d56da712debdb3700a4fe1a325df5fba385b241b63336",
			},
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
			"size": 15088,
			"sha256":
				"5b24f609e91ce2c70bce071506cee3870482c72f6f023e77cf688ad485b8700a",
		},
		"clips": [
			{
				"file": "AmazingFeature/resource/video/1.1.mp4",
				"size": 405027,
				"sha256":
					"6342339d6e5b1845c6334a3117e3c2255ee274cba6d3b13ba20a18fb5a4764ca",
				"width": 1024,
				"height": 512,
				"frames": 72,
				"fps": 24.0,
				"packed": true,
			},
			{
				"file": "AmazingFeature/resource/video/16.9.mp4",
				"size": 301419,
				"sha256":
					"795938f8f77bb9d7b58dff62d192045d4c19c031758d18e5e214c71b7a48ea0e",
				"width": 1024,
				"height": 512,
				"frames": 72,
				"fps": 24.0,
				"packed": true,
			},
			{
				"file": "AmazingFeature/resource/video/2.35.mp4",
				"size": 315649,
				"sha256":
					"557ea0086bb07454418742d26eda09e03c67975471fb0b922991b5b789ff2f7e",
				"width": 1024,
				"height": 512,
				"frames": 72,
				"fps": 24.0,
				"packed": true,
			},
			{
				"file": "AmazingFeature/resource/video/3.4.mp4",
				"size": 350998,
				"sha256":
					"c6a33205e095b212cceaecf051d6a249773876cf5f786df725275db12373e16f",
				"width": 1024,
				"height": 512,
				"frames": 72,
				"fps": 24.0,
				"packed": true,
			},
			{
				"file": "AmazingFeature/resource/video/4.3.mp4",
				"size": 251920,
				"sha256":
					"6790c36239b24695410f47de7f7400b3c5cd8db6ca226c4932e7aa16041fb5d8",
				"width": 1024,
				"height": 512,
				"frames": 72,
				"fps": 24.0,
				"packed": true,
			},
			{
				"file": "AmazingFeature/resource/video/5.8.mp4",
				"size": 257031,
				"sha256":
					"e95c6f5235dff5b0fd46ca13f51ab20bdcac93fc44a94b23aa5fc3597a402c79",
				"width": 1024,
				"height": 512,
				"frames": 72,
				"fps": 24.0,
				"packed": true,
			},
			{
				"file": "AmazingFeature/resource/video/9.16.mp4",
				"size": 256617,
				"sha256":
					"64665488f2664365f3d41faebdd1b5a329dbd1c56f5510bfbe6a171ee683ee9a",
				"width": 1024,
				"height": 512,
				"frames": 72,
				"fps": 24.0,
				"packed": true,
			},
		],
	},
	{
		"family": "seek",
		"kind": "chromatic-dream",
		"effectId": "7633048420135243032",
		"name": "变色梦核",
		"resourceId": "7633048420135243032",
		"packageHash": "caa71441d1582fe97b4b05704d6e39bf",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiTritone/xshader/shaderLib/shaderGLES/34e0d21ce57121217786d95a4ea964cb.frag",
			"size": 1503,
			"sha256":
				"5d4c5f6b7f65271ea754303257c6e314e202ca32c91f7273dcf79c3f2407bc00",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiCaustics/xshader/shaderLib/shaderGLES/33eb63f168318ffb7a8cd0105f9561af.frag",
				"size": 2977,
				"sha256":
					"5f27e9f921eb6a36dfde6376c27703f6855e175ff5857e3d56aa3dc4436e48b6",
			},
			{
				"file":
					"AmazingFeature/effects/LumiCaustics/xshader/shaderLib/shaderGLES/9ee6e396b806595a46549fe1494d94af.frag",
				"size": 1645,
				"sha256":
					"101ed2f0fc953fc4d4a9f25b56c8182cb42c6125e1d74a27338e2ef3aa6d174c",
			},
			{
				"file":
					"AmazingFeature/effects/LumiCaustics/xshader/shaderLib/shaderGLES/2a387582db6c6cd7dc5a5307d78876a2.frag",
				"size": 4964,
				"sha256":
					"962176cf25e5cc69634122dcc5ff8f019e89b5e3f57577aa48b179165c262261",
			},
		],
		"textures": [],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 14408,
			"sha256":
				"ee76a5ac112f4c314567cd13b4afd5e5e0b9158fc97896c0ebabd7072b5a45ac",
		},
		"clips": [
			{
				"file": "AmazingFeature/resource/video/16-9.mp4",
				"size": 809215,
				"sha256":
					"900a8e97f8908d34f0691c506bb571ddd6ce520c351e5cd708bb31fc2a76a8b7",
				"width": 960,
				"height": 540,
				"frames": 90,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/guangbo4.mp4",
				"size": 544069,
				"sha256":
					"977a1bee3265c3e000127cf927c7d97b41a351fcd34053d6f9abda5cc4b4531a",
				"width": 960,
				"height": 540,
				"frames": 90,
				"fps": 30.0,
				"packed": false,
			},
		],
	},
	{
		"family": "seek",
		"kind": "meadow-prelude",
		"effectId": "7628158624367840574",
		"name": "绿野序曲",
		"resourceId": "7628158624367840574",
		"packageHash": "82d60b1903ee474bbee332a645b713ba",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 0.5,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiAnimSeqLoadAndCrop/xshader/shaderLib/shaderGLES/eade43c2f1bac03288c074b3071433fe.frag",
			"size": 3669,
			"sha256":
				"cad2966ff735e42a7a8216d079ed833dd1f40764b1a19f39e2a711f038209109",
		},
		"stages": [],
		"textures": [
			{
				"name": "shizi_00000.png",
				"file": "AmazingFeature/resource/images/shizi_00000.png",
				"size": 4161,
				"sha256":
					"c0825c4fb4d051fd7574172bbcfb81a43cec13fc88d1e7cfc15b02a7d4b26ab6",
				"width": 150,
				"height": 147,
			},
			{
				"name": "sijiaoxing_00000.png",
				"file": "AmazingFeature/resource/images/sijiaoxing_00000.png",
				"size": 1889,
				"sha256":
					"9da6a7a2964b910bb8a3e2c218f35db03fa37b968d3bf5ad7cc503c63d0bc4f5",
				"width": 73,
				"height": 100,
			},
			{
				"name": "xiaohua_00000.png",
				"file": "AmazingFeature/resource/images/xiaohua_00000.png",
				"size": 5319,
				"sha256":
					"f191da485c76c650e435c0c2ea823eb48827fc74ddfde10068dec2ae078b8a2d",
				"width": 100,
				"height": 116,
			},
			{
				"name": "11_00000.png",
				"file": "AmazingFeature/resource/images/11_00000.png",
				"size": 201281,
				"sha256":
					"911df1b750461e1791c5839652b98a5fd1a52965919f656c07bd115cafe9ebc0",
				"width": 500,
				"height": 500,
			},
			{
				"name": "169_00000.png",
				"file": "AmazingFeature/resource/images/169_00000.png",
				"size": 119858,
				"sha256":
					"49a22044677e76ea8d732119511ad51e470b30e00ff98273e59c622eeacf02f4",
				"width": 500,
				"height": 282,
			},
			{
				"name": "185_00000.png",
				"file": "AmazingFeature/resource/images/185_00000.png",
				"size": 116745,
				"sha256":
					"2412c38f6fee1c2b5f8a75fb7273dce19e8e19cf85ccec46573a006014ffacdc",
				"width": 500,
				"height": 270,
			},
			{
				"name": "21_00000.png",
				"file": "AmazingFeature/resource/images/21_00000.png",
				"size": 114010,
				"sha256":
					"31cd083ed8613dcbf57f38212b7f6d0fb5f4aa4c9db58aa2e3d3ac640c8bafd3",
				"width": 500,
				"height": 250,
			},
			{
				"name": "235_00000.png",
				"file": "AmazingFeature/resource/images/235_00000.png",
				"size": 92708,
				"sha256":
					"48f05bc432bc4d0f59acd758b666166aed7e9d8eca4bdb3700e1dd05036c5584",
				"width": 500,
				"height": 213,
			},
			{
				"name": "34_00000.png",
				"file": "AmazingFeature/resource/images/34_00000.png",
				"size": 155635,
				"sha256":
					"72482f241bdd426ab34855475960166736153ce87f016818f3941e59adb071be",
				"width": 375,
				"height": 500,
			},
			{
				"name": "43_00000.png",
				"file": "AmazingFeature/resource/images/43_00000.png",
				"size": 156585,
				"sha256":
					"ed0dc5053a0f57d1b3221f10a74e10d37f298f65f6a6f6b4c9d264c223bff9ce",
				"width": 500,
				"height": 375,
			},
			{
				"name": "58_00000.png",
				"file": "AmazingFeature/resource/images/58_00000.png",
				"size": 110945,
				"sha256":
					"f38ad79f45796878b61f68a751ec148f1d55a420ae3edde3269a49b55d389d0a",
				"width": 231,
				"height": 500,
			},
			{
				"name": "916_00000.png",
				"file": "AmazingFeature/resource/images/916_00000.png",
				"size": 138428,
				"sha256":
					"42452ae3420cf6b0f457091ca65544733017a38a481e333da02083c647799922",
				"width": 282,
				"height": 500,
			},
		],
		"streams": [
			{
				"fps": 25,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/yinfu",
						"prefix": "yingu_",
						"frames": 75,
						"width": 300,
						"height": 109,
						"size": 2745493,
						"sha256":
							"5eb60f6efacbcc090347788fc880f96c909106f9668c3d44d080bb206348afed",
						"digits": 5,
					},
				],
				"rgbaAlpha": true,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 90528,
			"sha256":
				"2b75e9dc921104d149cae629cfc28ec7cf1d8219d366adbd810117f37c248022",
		},
		"clips": [
			{
				"file": "AmazingFeature/resource/video/xianpu1.mp4",
				"size": 260562,
				"sha256":
					"df4280031389ff185f9c370da7c282623ef1d75bcd66902a93d177562be6c826",
				"width": 300,
				"height": 110,
				"frames": 75,
				"fps": 25.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/xianpu2.mp4",
				"size": 340336,
				"sha256":
					"12d2ffe271055a6cb10bd26eb64e92e630dcbdf17f67ffdd02d732e9590b783a",
				"width": 500,
				"height": 98,
				"frames": 75,
				"fps": 25.0,
				"packed": false,
			},
		],
	},
	{
		"family": "seek",
		"kind": "pearl-frame",
		"effectId": "7657153752062889278",
		"name": "海星珍珠",
		"resourceId": "7657153752062889278",
		"packageHash": "586cf4489b93e3ed19ebdaea44fdd2e8",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0.5,
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiDropShadow/xshader/shaderLib/shaderGLES/3a4c2ecfda72b27056295ae5f67c3d57.frag",
			"size": 828,
			"sha256":
				"e1b46384bcc0870ff00b261befdaddcb4d327d8f853aef6811d7d1f8e29e75a0",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiDropShadow/xshader/shaderLib/shaderGLES/0359cd355f216772ea59de935179c22b.frag",
				"size": 1907,
				"sha256":
					"683afd6c86d1631b74f7dee2e21a060ee2ad60e2f7ff8b12110d86167b3c852e",
			},
			{
				"file":
					"AmazingFeature/effects/LumiDropShadow/xshader/shaderLib/shaderGLES/cd574ffebb75f6bda1fc53d91bb6b9c5.frag",
				"size": 1507,
				"sha256":
					"4e15483188c56b02c50b1352c4a9fc0af69d6da5458fddb93a9a73da8f7007c7",
			},
		],
		"textures": [
			{
				"name": "defaultMask.png",
				"file": "AmazingFeature/effects/LumiDropShadow/image/defaultMask.png",
				"size": 2879,
				"sha256":
					"5c612000f9a22c4ae5a297121ff1205e8ff6696c361ae5bdf6a4a0e6da8be6ea",
				"width": 64,
				"height": 64,
			},
			{
				"name": "beike1-1_00000.png",
				"file": "AmazingFeature/resource/images/beike1-1_00000.png",
				"size": 54553,
				"sha256":
					"85c3c7651fd30ae5b675ba013d88d6602c78518a8f74236efec754c501b270b3",
				"width": 300,
				"height": 274,
			},
			{
				"name": "beike2_00000.png",
				"file": "AmazingFeature/resource/images/beike2_00000.png",
				"size": 37214,
				"sha256":
					"867909c978632479e84c031e01aa0f13850067cd5abc65637609d72c1cdc925c",
				"width": 200,
				"height": 190,
			},
			{
				"name": "zhenzhu2_00000.png",
				"file": "AmazingFeature/resource/images/zhenzhu2_00000.png",
				"size": 17877,
				"sha256":
					"b5c60ddd79c6b49456f718221fbd7542b5888d4517e0225f649e014d7dc14c2f",
				"width": 200,
				"height": 222,
			},
			{
				"name": "169_00000.jpg",
				"width": 800,
				"height": 450,
				"jpegTable": true,
				"file": "AmazingFeature/resource/images/169_00000.jpg",
				"size": 29581,
				"sha256":
					"751e66584e1cbe3e17f384f2cf509d8004e61a2f17eab54321e10fb61f222787",
			},
			{
				"name": "1100000.png",
				"file": "AmazingFeature/resource/images/1100000.png",
				"size": 107191,
				"sha256":
					"eb1ce97d2ffacd938cbda4159a02a896d1b39896d23d46a1e191510e6e744fec",
				"width": 500,
				"height": 500,
			},
			{
				"name": "16900000.png",
				"file": "AmazingFeature/resource/images/16900000.png",
				"size": 62564,
				"sha256":
					"e2ca0114ae1e18294ea195d94d3308d7bd4fff46210c618277ed6f018743d892",
				"width": 500,
				"height": 282,
			},
			{
				"name": "18500000.png",
				"file": "AmazingFeature/resource/images/18500000.png",
				"size": 69035,
				"sha256":
					"15c0b2e09f2c674b85aa7c013daa32c4aad16e095070b3df82a0257880f81696",
				"width": 500,
				"height": 270,
			},
			{
				"name": "2100000.png",
				"file": "AmazingFeature/resource/images/2100000.png",
				"size": 65290,
				"sha256":
					"b92e70bf487812e42bd18b642727e2a187cb96c3fccf26a08cfa3c6d60542d62",
				"width": 500,
				"height": 250,
			},
			{
				"name": "23500000.png",
				"file": "AmazingFeature/resource/images/23500000.png",
				"size": 55883,
				"sha256":
					"1805b1bcfd3347a5ebe899eb1b64cc298d02c1f23a016d8c5f31ef14cb6fc394",
				"width": 500,
				"height": 213,
			},
			{
				"name": "34.png",
				"file": "AmazingFeature/resource/images/34.png",
				"size": 91529,
				"sha256":
					"71bb33341a0d24e13be2e4b6005ef8cfcd64a91b36338662499deca111a64d7b",
				"width": 375,
				"height": 500,
			},
			{
				"name": "4300000.png",
				"file": "AmazingFeature/resource/images/4300000.png",
				"size": 94448,
				"sha256":
					"b06ca572dfaf676adac19bf4906b9f60cceb53330032a57a4cb07279badffbad",
				"width": 500,
				"height": 375,
			},
			{
				"name": "5800000.png",
				"file": "AmazingFeature/resource/images/5800000.png",
				"size": 42964,
				"sha256":
					"4d1053f626db0603f14191140033757e76ce8b1e63892c1bd9ba08b9bd2203dc",
				"width": 231,
				"height": 500,
			},
			{
				"name": "91600037.png",
				"file": "AmazingFeature/resource/images/91600037.png",
				"size": 56491,
				"sha256":
					"43481a09b5b49dd3746c7cbc4522fefb2844ac707ec0a686dc7aecf8da775f1e",
				"width": 282,
				"height": 500,
			},
			{
				"name": "11zhezhao.png",
				"file": "AmazingFeature/resource/images/11zhezhao.png",
				"size": 96,
				"sha256":
					"a71955c3c4827c14903d7d78237c3544b8621887c22e4a463e8c693154966b96",
				"width": 20,
				"height": 20,
			},
			{
				"name": "169zhezhao.png",
				"file": "AmazingFeature/resource/images/169zhezhao.png",
				"size": 722,
				"sha256":
					"a1113871f73d288e7cdc4f3ace57c589172b87959cb7b34f9c7d85351ca29173",
				"width": 300,
				"height": 168,
			},
			{
				"name": "185zhezhao.png",
				"file": "AmazingFeature/resource/images/185zhezhao.png",
				"size": 733,
				"sha256":
					"dc900bc6597687fb75f353971bc2e90fa4abc3d79bed3f733106afd1c2e3389e",
				"width": 300,
				"height": 162,
			},
			{
				"name": "21zhezhao.png",
				"file": "AmazingFeature/resource/images/21zhezhao.png",
				"size": 1996,
				"sha256":
					"a7cf55f3bc374ef1d17285038569bfa4cffc85197bf24c75911c8dd373e99cd3",
				"width": 300,
				"height": 150,
			},
			{
				"name": "235zhezhao.png",
				"file": "AmazingFeature/resource/images/235zhezhao.png",
				"size": 645,
				"sha256":
					"d4bb49d61d873e435526c34a2f629437d3e58d7063238b9aef9a9f989a71beae",
				"width": 300,
				"height": 127,
			},
			{
				"name": "34.zhezhao.png",
				"file": "AmazingFeature/resource/images/34.zhezhao.png",
				"size": 1326,
				"sha256":
					"79456388df8229891ed89e4e52085f1884aa5794ea2aff4abc2f62b76582b9d4",
				"width": 225,
				"height": 300,
			},
			{
				"name": "43zhezhao.png",
				"file": "AmazingFeature/resource/images/43zhezhao.png",
				"size": 1064,
				"sha256":
					"5203d64cc26b62802c01b84bb709fe52683d3990952dbcbab4b3709b3a99a81e",
				"width": 300,
				"height": 225,
			},
			{
				"name": "58zhezhao.png",
				"file": "AmazingFeature/resource/images/58zhezhao.png",
				"size": 1040,
				"sha256":
					"6061f679ec9cf8b6bd41e592428a7fec2bc8cd1f601ab2b1a9222daa9e444529",
				"width": 138,
				"height": 300,
			},
			{
				"name": "916zhezhao.png",
				"file": "AmazingFeature/resource/images/916zhezhao.png",
				"size": 93,
				"sha256":
					"612d2f2b2bc5154b13096e256cd0275da65ddff6d482059aa31e0a3001c44cef",
				"width": 11,
				"height": 20,
			},
		],
		"streams": [
			{
				"fps": 25,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/beike-dong1-1",
						"prefix": "beike-dong1-1_",
						"frames": 75,
						"width": 200,
						"height": 170,
						"size": 2173560,
						"sha256":
							"97b1a1024bebb7ee545ae650169e4cce1fa3258071891590180c5ab93e73cd0e",
						"digits": 5,
					},
				],
				"rgbaAlpha": true,
			},
			{
				"fps": 25,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/beike-dong2",
						"prefix": "beike-dong2_",
						"frames": 75,
						"width": 300,
						"height": 300,
						"size": 3442863,
						"sha256":
							"8da86770dde57eac6bc5906bbdd16c623658d747d6b8bda323c7eb1d999bb9d2",
						"digits": 5,
					},
				],
				"rgbaAlpha": true,
			},
			{
				"fps": 25,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/shanguang",
						"prefix": "shangguang_",
						"frames": 75,
						"width": 200,
						"height": 194,
						"size": 398584,
						"sha256":
							"667dc9d211d0b4fe67ce02c6ca29c83d1acc042ba07079fcab7f517aa93e62e7",
						"digits": 5,
					},
				],
				"rgbaAlpha": true,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 88894,
			"sha256":
				"ccca8fad7d254038cf0e4bade50f728d95359ba30c77f2d111c06e28ea81f598",
		},
	},
] as const;
