export const SEEK_FOCUS_PRESETS = [
	{
		"family": "seek",
		"kind": "idea-focus",
		"effectId": "7395461003590389026",
		"name": "灵机一动",
		"resourceId": "6982806720867209765",
		"packageHash": "d61f823e292e8f3c9480b737f769b91c",
		"category": "31759",
		"vip": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_background_animation",
		"secondaryDefault": 0.6,
		"extraControls": [
			{
				"key": "sticker",
				"defaultValue": 1,
			},
			{
				"key": "effects_adjust_size",
				"defaultValue": 0.5,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/7496a6911ed5171162f33acfa6ea2605/shaderGLES/c08e36c4f69b75c0bb78c7718da7d47b.frag",
			"size": 535,
			"sha256":
				"09b383fc27662430d701d3a9f3871a34b90648046efa95ee3ab61467659b1ed4",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/cd66ea2510e76825659b350b4304d2fd/shaderGLES/c86bd0803e43b37ca04dee020e8b8e49.frag",
				"size": 558,
				"sha256":
					"172eb7eca38700ac687b433a0602897c6c0086f3488108b61654e826a380074f",
			},
		],
		"textures": [],
		"animation": {
			"file": "AmazingFeature/lua/SeekModeScript.lua",
			"size": 4785,
			"sha256":
				"6e9abac767c5f6f2efbdb20c8114587c9676dfccc430a4b253640e90ae671a1f",
		},
	},
] as const;
