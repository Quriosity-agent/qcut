export const BODY_BEAMS = [
	{
		"family": "portrait-effect",
		"kind": "body-beam",
		"effectId": "7538465081907137817",
		"name": "红色射线",
		"resourceId": "7538465081907137817",
		"packageHash": "7bc534df5c519c937ed7650e3155f5eb",
		"category": "34204",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_horizontal_shift",
		"defaultValue": 0.3925,
		"secondarySlider": "effects_adjust_vertical_shift",
		"secondaryDefault": 0.3387,
		"extraControls": [
			{
				"key": "effects_adjust_size",
				"defaultValue": 0.6425,
			},
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 4969,
			"sha256":
				"9732c6b2783e33057c6095c0d09ae61a58d330bf4b3e0993ba1dae311a821736",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiAnimSeqFace",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"c0625ed12ff4c8ab9510e6cf02bfeca6.frag",
				],
				"size": 3152,
				"sha256":
					"ab83ffb4e742cd28b97e87dce827731239ecdaa9becff80f681f0455c2865c06",
			},
		],
		"images": [
			{
				"segments": ["AmazingFeature", "resource", "images", "sheguang.png"],
				"size": 160535,
				"sha256":
					"348be284ae41cc6fd38455ed076cff2df6f096994e80bb84cb3800e5b109d8ca",
				"width": 1000,
				"height": 2000,
			},
		],
	},
] as const;
