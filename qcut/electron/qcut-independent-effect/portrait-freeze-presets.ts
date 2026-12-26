export const PORTRAIT_FREEZES = [
	{
		"family": "portrait-effect",
		"kind": "portrait-freeze",
		"effectId": "7395461187770535168",
		"name": "情绪定格",
		"resourceId": "7298250619167445531",
		"packageHash": "3e66a25c1d6814e470c01f137e0c4210",
		"category": "31759",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_intensity",
		"defaultValue": 0.6,
		"secondarySlider": "effects_adjust_range",
		"secondaryDefault": 0.6,
		"extraControls": [
			{ "key": "effects_adjust_speed", "defaultValue": 0.5 },
			{ "key": "effects_adjust_filter", "defaultValue": 0.1 },
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 50392,
			"sha256":
				"edeb707dd81c12ade3525f27104810244d53d5d4c5b3867477e045fda29ee4fe",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"d270a36e13276a029841940be3b77f5b",
					"shaderGLES",
					"717596320ba2130fcaaa149ceca11ce3.frag",
				],
				"size": 425,
				"sha256":
					"2329df3d7c73c7e5b3bf798249502391889d5ce788b16ada7c710c6b921bffeb",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"b56faa019a6a684b2319625ac999cd26",
					"shaderGLES",
					"914658be4ffc83fcd777297d4ca367e7.frag",
				],
				"size": 716,
				"sha256":
					"2b4be60740e97636012279157a90de44ffa4dd9dda6d2df868c5a725f2c0f03f",
			},
		],
	},
] as const;
