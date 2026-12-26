export const PORTRAIT_SCANS = [
	{
		"family": "portrait-effect",
		"kind": "portrait-scan",
		"effectId": "7399497410029882676",
		"name": "扫描 II",
		"resourceId": "7000630959565443614",
		"packageHash": "ddaaaeb0a0eee6845508fd23b948376b",
		"category": "34207",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_range",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_color",
		"secondaryDefault": 1,
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 10666,
			"sha256":
				"9c5dc5f1fb7c532f757ff151cc93b54846e2ee769c7ab9097f3f1e5e35de3ee5",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"594b7e3db60d7fe82d7e95df52787f8e",
					"shaderGLES",
					"ada21ed077252bb9a0ea204087a0c47a.frag",
				],
				"size": 245,
				"sha256":
					"455f68cf44860f3634f4426e480a0e90d81dcfb5b836de8c227bbf5fa5755075",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"e110aae1709588c8e69831bb0e89cbdc",
					"shaderGLES",
					"a3ece28bcea6ebfc6f816bdd1c280c3f.frag",
				],
				"size": 1626,
				"sha256":
					"effbd2b78a25de3a417162ea55c7a1b4f7f68807ec9f1a40aa0bdaab1a31f5f9",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"65087bd91f2e10a6b053a5aea6435ae4",
					"shaderGLES",
					"533943e3c6ac68abf1e795b62ea87b0d.frag",
				],
				"size": 1641,
				"sha256":
					"9e9872a216a4ed3f5c05940887806ac64994c8b36441655a73a8a503938265b9",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"d77e0b7053468798cee3a8cde93badeb",
					"shaderGLES",
					"30eca8e67abcdec53f5ed13e0e810c87.frag",
				],
				"size": 318,
				"sha256":
					"a23a131a8b926bf379b7929381040d4a7fb2265b55a22e44b829fdb2e0af50ed",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"3144d6f080d85f5ca3912cda90f8aa12",
					"shaderGLES",
					"b460303b5eb6ae1ecc3c9138416e8059.frag",
				],
				"size": 458,
				"sha256":
					"ad3e476f6ef6bfdf6da2b247620b63821b3591e2ddc081e18c464f712432274b",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"f39a5aec300c02d5ee55e5f002974e5d",
					"shaderGLES",
					"dfb7e14f20097b1792714166f870e3f9.frag",
				],
				"size": 6999,
				"sha256":
					"09273c16359ecb1c3ea4f42303e46d50a09ef4deeeec8a4d112da591dd6e04af",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"547ecb07f4ae89b0d580cd1881d5cb32",
					"shaderGLES",
					"dc91b47ed4b0c2b9bfbdd604ee112a82.frag",
				],
				"size": 911,
				"sha256":
					"8a514c5619627e21e8ec3360b459e3bb0090ca11a33682be916579ecc35de976",
			},
		],
		"streams": [
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/seq/6-dianji",
						"prefix": "6-dianji_",
						"digits": 5,
						"width": 500,
						"height": 500,
						"frames": 17,
						"size": 157507,
						"sha256":
							"d830a65a9f457cb9eb64db78dda91b2f85d1a7aca4695c077e7999857570caaa",
					},
				],
				"paletteAlpha": true,
			},
		],
	},
] as const;
