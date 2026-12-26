export const SEEK_SHAKE_PRESETS = [
	{
		"family": "seek",
		"kind": "shake-camera",
		"effectId": "7399494164552928552",
		"name": "摇晃运镜",
		"resourceId": "7241063267357954619",
		"packageHash": "4d77c351eeea86bed84fe0f2e1b87991",
		"category": "7730",
		"vip": true,
		"defaultDurationMs": 3000,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.35,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.8,
		"extraControls": [
			{ "key": "effects_adjust_blur", "defaultValue": 1 },
			{ "key": "effects_adjust_luminance", "defaultValue": 0.8 },
			{ "key": "effects_adjust_size", "defaultValue": 0.8 },
		],
		"animation": {
			"file": "AmazingFeature/lua/SeekModeScript.lua",
			"size": 83609,
			"sha256":
				"478240fd823ca66208ccbda26ec657428e0d2d32c1844556b00018d35df99a16",
		},
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/04419dee2de597868a90c4685cf37e79/shaderGLES/e86b0bc745876cc0c3844ffa551957c2.frag",
			"size": 1706,
			"sha256":
				"8dd7b59837d603201af4ce8d2e6bc98e9b051e5ecb1266eca27eda1e7a194504",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/7644ce890ad846f892324dc821306e49/shaderGLES/d29f75d41ee938157fb1c8c521c7b8e7.frag",
				"size": 2319,
				"sha256":
					"28afa839182b0da901fa7566930825927f6b52d2867d96c9bcf0c09ab5ab16e2",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/af5e50bd84fc964c8bab30f199e1bc0c/shaderGLES/2e91943206f1bf1686e4deb991abf33a.frag",
				"size": 1891,
				"sha256":
					"266c9b327ffcdc0792c23b1d313a28140ae376a794d0a83bda406e89b95b43a1",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/897b6fe4bf071b3caed784d6f66efdbb/shaderGLES/d7faee8eddc68fb5e1b97f9295b4c342.frag",
				"size": 638,
				"sha256":
					"d8a4d894495d89b780194c70db0de2844751e9f4384cf3d525799926038e800f",
			},
		],
		"textures": [],
	},
] as const;
