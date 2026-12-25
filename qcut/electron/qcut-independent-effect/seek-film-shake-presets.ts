export const SEEK_FILM_SHAKE_PRESETS = [
	{
		"family": "seek",
		"kind": "film-shake",
		"effectId": "7399495699882102031",
		"name": "胶片抖动",
		"resourceId": "7075213848558440990",
		"packageHash": "53c87958e23f0b868cb0e65bfa0d612a",
		"category": "7731",
		"vip": false,
		"slider": "effects_adjust_filter",
		"defaultValue": 1,
		"secondarySlider": "effects_adjust_texture",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_noise",
				"defaultValue": 0.5,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/d47a82531a29e5efffc3387890f7e222/shaderGLES/f1b91c7c2994c4f882f5910425d90716.frag",
			"size": 305,
			"sha256":
				"72518cbdd7165d2182120efecd7f75fa690b61338fa910db96fbeac4e1fe8218",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/638191f9adc7885fa5f1f13a29199dab/shaderGLES/36b1dc004ec5844c2c4752ad6cad7617.frag",
				"size": 4848,
				"sha256":
					"4e12fab8d90b3def542dcbae147ae1f92dfb9462cbe4854d5d8b8f5d2358a48c",
			},
		],
		"textures": [
			{
				"name": "filter.png",
				"file": "AmazingFeature/image/filter.png",
				"size": 278539,
				"sha256":
					"abaa44a8a90f17e7ce8cd7114cafc5f28d25377d5dc40bf9a0ebb46a472b96be",
				"width": 512,
				"height": 512,
			},
			{
				"name": "clipname1_8010.png",
				"file": "AmazingFeature/image/clipname1_8010.png",
				"size": 219716,
				"sha256":
					"7496706e5529f988c05f29d0088a7d4fc3de3f3e76d46a3c54786bb8d6549c09",
				"width": 552,
				"height": 960,
			},
			{
				"name": "clipname1_8011.png",
				"file": "AmazingFeature/image/clipname1_8011.png",
				"size": 498400,
				"sha256":
					"aae9dd755f438ea2f23c6a338c9f7deef73426042d0036ec690114d11dc90000",
				"width": 562,
				"height": 1000,
			},
		],
		"streams": [
			{
				"fps": 16,
				"strips": [
					{
						"directory": "AmazingFeature/seq/a",
						"prefix": "a",
						"frames": 28,
						"width": 500,
						"height": 500,
						"size": 583691,
						"sha256":
							"e34a4a4d18600b392710d4e4e6ebab9aef8fc4f947b33723b08729eaf9ff8e08",
					},
				],
				"paletteAlpha": true,
			},
		],
	},
] as const;
