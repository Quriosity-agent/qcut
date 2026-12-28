export const BODY_PATHS = [
	{
		"family": "portrait-effect",
		"kind": "body-path",
		"effectId": "7399498090979265832",
		"name": "运动轨迹",
		"resourceId": "7389547512987652658",
		"packageHash": "684fe453686b8c4911d6c27685baef0f",
		"category": "34207",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_number",
		"defaultValue": 0.4,
		"secondarySlider": "effects_adjust_texture",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_color",
				"defaultValue": 1,
			},
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 57889,
			"sha256":
				"4dad424c5cb4eb3d1199a16123951c6762d6c08f4746d2dba77d011652a00491",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"3e13a97ef7bf1f0e5673ab0bbe17534a",
					"shaderGLES",
					"732da2346c7519b8c8d99ec390466e53.frag",
				],
				"size": 3530,
				"sha256":
					"62c064c182e840d90dbe6b6298f354d003eb62dcff214ea0bc8245b5442a3c93",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"4dd00dfca70200fca858d352745322a8",
					"shaderGLES",
					"0316db8b5ca69ac81e237d689ea876a6.frag",
				],
				"size": 924,
				"sha256":
					"ffe9dddb38a713acc05df4e5f19f324fc4eb5eaa63bf22a28b707734abc78179",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"bb32c17f2a2067099610ad976c07983f",
					"shaderGLES",
					"2e427d9514bc188391420719cb8939a8.frag",
				],
				"size": 3202,
				"sha256":
					"cfeefd24338d55b7864ee90117fb281bf98b02a6a1b7df704fe1fae1f258f415",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"fdb1adc1fd879e08ecaaa8b39ce8380d",
					"shaderGLES",
					"1eef03d547692a763b6fcdca6489e635.frag",
				],
				"size": 217,
				"sha256":
					"1a54032c113d4aa98d539264f2fac39aa92f63f1d6fbffc68342a5467a85ac2c",
			},
		],
	},
] as const;
