export const SEEK_TRAILS_PRESETS = [
	{
		"family": "seek",
		"kind": "vertigo-trail",
		"effectId": "7399494224221097250",
		"name": "幻觉",
		"resourceId": "6709706311455478285",
		"packageHash": "a1d57094bf9fff0490db669b243a117f",
		"category": "7730",
		"vip": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 1,
		"secondarySlider": "effects_adjust_filter",
		"secondaryDefault": 1,
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/5e9261ef6a8d6906a6f3b316face2bf2/shaderGLES/b72aa06f4cc06b0d37f65b9b72b4cbd8.frag",
			"size": 1661,
			"sha256":
				"08445c2f26484b08bb3a52013ac0f5e7aad1c7bb50f6e0ed243634608af0d2c5",
		},
		"stages": [],
		"textures": [
			{
				"name": "lookup_vertigo.png",
				"file": "AmazingFeature/image/lookup_vertigo.png",
				"size": 189580,
				"sha256":
					"39c42e08abe401673c2eea9a4e031397dac3f89b17c899a44dd8351911cf54e9",
				"width": 512,
				"height": 512,
			},
		],
	},
	{
		"family": "seek",
		"kind": "rainbow-trail",
		"effectId": "7399496873943338280",
		"name": "彩虹幻影",
		"resourceId": "6756845151630397960",
		"packageHash": "6a8381cc8cc7eda5a58368d8d102ba93",
		"category": "7730",
		"vip": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 1,
		"secondarySlider": "effects_adjust_filter",
		"secondaryDefault": 1,
		"fragment": {
			"file":
				"amazingfeature/Library/ShaderData/5f13f513cc3d2972ab06a56997c56f0e/shaderGLES/2a30098a70dc3ffe8bdee9a30e8a5026.frag",
			"size": 1764,
			"sha256":
				"a6be9ada63906538582dd27d51682d880a22174b1547340f5ec0b453f9f08794",
		},
		"stages": [],
		"textures": [
			{
				"name": "lookup_vertigo.png",
				"file": "amazingfeature/image/lookup_vertigo.png",
				"size": 16140,
				"sha256":
					"41de52b20386ab2c1e991f909467f2f72c9f3fc23b5cf0feee9c7af2e65afe2b",
				"width": 512,
				"height": 512,
			},
		],
	},
] as const;
