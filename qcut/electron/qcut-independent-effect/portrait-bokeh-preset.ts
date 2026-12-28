export const PORTRAIT_BOKEH = [
	{
		"family": "portrait-effect",
		"kind": "portrait-depth",
		"effectId": "7399497198813187343",
		"name": "光斑虚化",
		"resourceId": "7297154514262430259",
		"packageHash": "1a6270687bdb36c8c7a0048af5c0b21e",
		"category": "7728",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_color",
		"defaultValue": 0,
		"secondarySlider": "effects_adjust_luminance",
		"secondaryDefault": 0.6000000238418579,
		"extraControls": [
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 0.6000000238418579,
			},
			{
				"key": "effects_adjust_range",
				"defaultValue": 0,
			},
		],
		"layout": "bokeh",
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"shaders",
					"calc_coc-0-ec90",
					"gles2",
					"86c4.frag",
				],
				"size": 1607,
				"sha256":
					"22455849c1038817f9bb9c87d805b7f3eb5dc42bff36390750d3e75bcc293fc1",
			},
			{
				"segments": [
					"AmazingFeature",
					"shaders",
					"step1-0-75a9",
					"gles2",
					"620f.frag",
				],
				"size": 5202,
				"sha256":
					"610c2005439a312325e0ccdf7b1d5d588cf170c8c698d5db37858c99184f68eb",
			},
			{
				"segments": [
					"AmazingFeature",
					"shaders",
					"step2-0-ca1d",
					"gles2",
					"715a.frag",
				],
				"size": 961,
				"sha256":
					"5a7f6d0b1a4bf7e9fc238ca1febe191ffa5404c3a2b608247e64c0267ebc1d98",
			},
		],
		"images": [],
		"requiresDepth": true,
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 6880,
			"sha256":
				"a9db551aac3d3960a18c7cfe11a37c493a57d0b6aa84ba93f011863adbba0452",
		},
	},
] as const;
