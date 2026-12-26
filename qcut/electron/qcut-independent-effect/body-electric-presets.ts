export const BODY_ELECTRICS = [
	{
		"family": "portrait-effect",
		"kind": "body-electric",
		"effectId": "7399497375112334644",
		"name": "电光描边",
		"resourceId": "7171723380003967496",
		"packageHash": "46741fbc2a792fb90510fb6cfa3a9272",
		"category": "34207",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_size",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_range",
		"secondaryDefault": 0.9,
		"extraControls": [
			{ "key": "effects_adjust_distortion", "defaultValue": 0.7 },
			{ "key": "effects_adjust_color", "defaultValue": 0 },
			{ "key": "effects_adjust_speed", "defaultValue": 0.5 },
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 4558,
			"sha256":
				"32d37cf9b0ae67bf02221a568375d340bfaff00079aa7ba49b22f3e84d516427",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"cb17659bf1c75cd3e31351427c0cb169",
					"shaderGLES",
					"b76fa90655c72945d61597ede1cc7c16.frag",
				],
				"size": 2391,
				"sha256":
					"caa75b3b0bbd8393516e2ad701d15e109e8e03d53be6a45e89b7a2f2a6fba7ff",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"efff82aa577058522d8a2c9ce97f8872",
					"shaderGLES",
					"ed73308f9fcb81ec379589459e248e56.frag",
				],
				"size": 2921,
				"sha256":
					"b7342cb4f2f04c62b35ae9bce34a5e3aed2c3702fa1e996d9db0ab341c2e2e6c",
			},
		],
	},
] as const;
