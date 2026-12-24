export const SEEK_PUSH_PRESETS = [
	{
		"family": "seek",
		"kind": "local-camera-push",
		"effectId": "7399494621228813568",
		"name": "局部推镜",
		"resourceId": "7301528497577529906",
		"packageHash": "c0217009442bcbebe34869b300ad7b66",
		"category": "7730",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.3333333333,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.6,
		"extraControls": [
			{
				"key": "effects_adjust_luminance",
				"defaultValue": 0.6,
			},
			{
				"key": "effects_adjust_horizontal_chromatic",
				"defaultValue": 0.4,
			},
			{
				"key": "effects_adjust_distortion",
				"defaultValue": 0.3,
			},
			{
				"key": "effects_adjust_horizontal_shift",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_vertical_shift",
				"defaultValue": 0.5,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/16ed32c1f3d465cba403ba5096e0c48e/shaderGLES/649cdf94e86281633d7aa2f80acd213f.frag",
			"size": 1713,
			"sha256":
				"381026d14c0073af9d77693787397426e789877ada641c1e7f1f454fea97853d",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/57c12b542e6c96c62fafa4fcb15e50b1/shaderGLES/c1f60b0e1d68f53b90ab004c5808f531.frag",
				"size": 1429,
				"sha256":
					"d2ec6ad4cee9ccc11e396c16e5b3d9aee32e976078c8fa6a499d734d3ba09b44",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/79d45ff763b99b8443d151b2f0d3adb2/shaderGLES/3067a8dba3111942096b4a1a86eccfac.frag",
				"size": 852,
				"sha256":
					"e56f68f11e7b3786a3b70a6029435ba12652c7c17193179ae2db810cc7faca0e",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/339e99117311c0c3d19c6ec40a9f02cf/shaderGLES/eedce041ffc35212e82eb1678abd3e43.frag",
				"size": 13246,
				"sha256":
					"06268fc4f3ce965550f6ee985bed44b79d2c40fb88cb5c5432c208863a899fd7",
			},
		],
		"textures": [],
		"animation": {
			"file": "AmazingFeature/lua/SeekModeScript.lua",
			"size": 144179,
			"sha256":
				"6baad1db9607d4a040fff3f2f642756119eab19d39cd915117981e55b4bf84a1",
		},
	},
] as const;
