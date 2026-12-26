export const BODY_CLONES = [
	{
		"family": "portrait-effect",
		"kind": "body-clone",
		"effectId": "7399498372672965923",
		"name": "分身",
		"resourceId": "7194734735434715704",
		"packageHash": "44fbd984559ed7410c2b12ed4f09d856",
		"category": "40521",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_distortion",
		"defaultValue": 0.2,
		"secondarySlider": "effects_adjust_speed",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_number",
				"defaultValue": 1,
			},
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 1,
			},
			{
				"key": "effects_adjust_rotate",
				"defaultValue": 0,
			},
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 8260,
			"sha256":
				"228a445bdc42b433163fadae0a23d131fa89d18b98c4163ba2d35e014a93d557",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"08a699f3a18a23673a099b1872906d22",
					"shaderGLES",
					"0bcf34fd7cbdcca30190a4f71986940d.frag",
				],
				"size": 242,
				"sha256":
					"9a9d3900e6959b84f6d7722a300b404bf4c1770501e153224458f5cfb141fdd5",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"92fc4291b01a828da5a4b9dcabf1c982",
					"shaderGLES",
					"2772419aa9a77be22e0091374cb35be1.frag",
				],
				"size": 172,
				"sha256":
					"b00f70b1992f5b1891076db28ea2bf4c8a9f32a2d18da59391816f030088147d",
			},
		],
	},
] as const;
