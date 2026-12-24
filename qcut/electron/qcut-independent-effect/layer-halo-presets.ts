export const LAYER_HALO_PRESETS = [
	{
		"family": "seek",
		"kind": "rainbow-halo",
		"effectId": "7399494761217821967",
		"name": "彩虹光影",
		"resourceId": "7377004728208593447",
		"packageHash": "8aec9c68a29438713178c3ab04dbcaaa",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_horizontal_shift",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_vertical_shift",
		"secondaryDefault": 0.4,
		"extraControls": [
			{
				"key": "effects_adjust_rotate",
				"defaultValue": 0,
			},
			{
				"key": "effects_adjust_size",
				"defaultValue": 0.66,
			},
			{
				"key": "effects_adjust_filter",
				"defaultValue": 0.6,
			},
			{
				"key": "effects_adjust_background_animation",
				"defaultValue": 1,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/e0b354a9435a32114fe6f813007f9826/shaderGLES/be19c9e0de5334ba949a72e938689e2d.frag",
			"size": 1422,
			"sha256":
				"b78f7f099a824622915d32f079938e5dbbbe36b6023d9e65f7089a0aed002509",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/f74069e1f90c92a2366148b949ba343e/shaderGLES/7c28ed0acd7d411454d0306f4c4268cd.frag",
				"size": 646,
				"sha256":
					"b1dd1efc9bddb4b1ae8b31f6871f7567f3301a5534443b6207097c284d61d49a",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/27c709feb5a2736a551bc8d1af9825d1/shaderGLES/19d9f56080ddcaf7cd5680bd66906aef.frag",
				"size": 1777,
				"sha256":
					"5e5a77fd997d41a6c662a88c518559a4fbd86b899edce2ad5b78c8ff98bf37d3",
			},
		],
		"textures": [
			{
				"name": "滤镜.png",
				"file": "AmazingFeature/resource/images/滤镜.png",
				"size": 247855,
				"sha256":
					"619dc83238121d6db7b858cf4f3ee611a06c5b057225ee64a13ec35c2be49529",
				"width": 512,
				"height": 512,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 15131,
			"sha256":
				"5dfc9a393f6ba2340d3bf8df4494959adf7ae8b7aafeb60eefdc362ac4c0323b",
		},
		"streams": [
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/光晕",
						"prefix": "光晕_",
						"frames": 68,
						"width": 270,
						"height": 480,
						"size": 468588,
						"sha256":
							"ccaa9b31dfa2a18d85e6777c27f591024c5739b24c9507c9a280943a8cba768d",
						"digits": 5,
					},
				],
				"rgbaAlpha": true,
			},
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/seq/sunLight",
						"prefix": "sunLight_",
						"frames": 68,
						"width": 406,
						"height": 600,
						"size": 1301359,
						"sha256":
							"ecbc83da3ac5965d5ccdd2db5d60b287cea875b77fb7b6baba15de4dc400bf17",
						"digits": 5,
					},
				],
				"paletteAlpha": true,
			},
		],
	},
] as const;
