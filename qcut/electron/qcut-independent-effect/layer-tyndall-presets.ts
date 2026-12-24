export const LAYER_TYNDALL_PRESETS = [
	{
		"family": "seek",
		"kind": "tyndall-spin",
		"effectId": "7399493147560054016",
		"name": "丁达尔旋焦",
		"resourceId": "7361697260960223759",
		"packageHash": "dc084201f9ba2e82ee0bbc98af61e6a4",
		"category": "39547",
		"vip": true,
		"slider": "effects_adjust_texture",
		"defaultValue": 0.8,
		"secondarySlider": "effects_adjust_filter",
		"secondaryDefault": 0.4,
		"extraControls": [
			{
				"key": "effects_adjust_luminance",
				"defaultValue": 0.55,
			},
			{
				"key": "effects_adjust_blur",
				"defaultValue": 0.4,
			},
			{
				"key": "effects_adjust_range",
				"defaultValue": 0.4,
			},
			{
				"key": "effects_adjust_background_animation",
				"defaultValue": 0.3,
			},
			{
				"key": "effects_adjust_size",
				"defaultValue": 1,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/116e41d92e111e6a928dba96679e37a4/shaderGLES/c8962c5b50371a4e0867105d102ddf33.frag",
			"size": 818,
			"sha256":
				"203dd84432b20fa379b59a2230363de2aad5448656181d788cb3d218d2f5013d",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/553d461ab1b865cf647c201d792b1e8b/shaderGLES/6a7120b564aa9914cfe1d4de72f435b5.frag",
				"size": 4511,
				"sha256":
					"a01db1451dcb82453374d6fd4589a77fc2144ac4adfbda1f0efebaa2b40844c4",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/331c51ff2dbf18fe60e888fade329f2f/shaderGLES/8ca17bd8185562cc0bc8fc91a721e79a.frag",
				"size": 9973,
				"sha256":
					"2071e109fdd60e13f69ebd6aff779bbdec38533de4b23d43f5e3c4c3bee82ea5",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/8f5acb4117aa54ac152d3d95f59ff116/shaderGLES/7d7b762660277afe771426b44d8ea239.frag",
				"size": 2688,
				"sha256":
					"7c37c80dc197b387a6d41ebb3cfa39620c2ab1b9a83acc1ad33dbcf1b520332b",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/3a44446549ae2aba81bcb22bafdb9cef/shaderGLES/4dc6b8b6176d49efc77dde431b57cdc5.frag",
				"size": 5129,
				"sha256":
					"daef3d39ac2f29e6a2b23c364775687ffd611c9f27a8a531f61a04d789b18ca3",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/ac80c0e1fd400e74d518dd0869dbe8fb/shaderGLES/971046aa5d3356914f4e5c53016989bb.frag",
				"size": 681,
				"sha256":
					"d1bbd0d367c7c59ec9fd8bd44178e2b163767cd7c1230e58c0c8e3228debeea8",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/984d6fc20580bc1bd6731ec63cbb3e26/shaderGLES/c611fb47afc88806036a4faccc110443.frag",
				"size": 1713,
				"sha256":
					"630831e8602a1b31a07b12e47679a0e413b64d17437198613e7ff8a7c19b7f40",
			},
		],
		"textures": [
			{
				"name": "00000.png",
				"file": "AmazingFeature/resource/images/00000.png",
				"size": 28543,
				"sha256":
					"34c9233d2a99d69146d1676bb6d82fbe226f6e0f0e7bf5cb18b4188eb182333a",
				"width": 360,
				"height": 360,
			},
			{
				"name": "LumiSolidColor#000000FF.png",
				"file": "AmazingFeature/resource/images/LumiSolidColor#000000FF.png",
				"size": 68,
				"sha256":
					"043167cee23b1f66fe8bb089b18e0a3141a4be59dc784ab7bc72642af257aa90",
				"width": 1,
				"height": 1,
			},
			{
				"name": "filter0.png",
				"file": "AmazingFeature/resource/images/filter0.png",
				"size": 247855,
				"sha256":
					"619dc83238121d6db7b858cf4f3ee611a06c5b057225ee64a13ec35c2be49529",
				"width": 512,
				"height": 512,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 4062,
			"sha256":
				"810fce877b91d1d1b34ec3e5d34c1005da5aac7c07a4a90ebd31c0488d1f7353",
		},
		"clips": [
			{
				"file": "AmazingFeature/resource/video/00.mp4",
				"size": 36852,
				"sha256":
					"133ca541c029d68ab3c29da05829f90d81f43539a79bb9d8209ff3c1d2249876",
				"width": 1080,
				"height": 1080,
				"frames": 90,
				"fps": 30.0,
				"packed": false,
			},
		],
	},
] as const;
