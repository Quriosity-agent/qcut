export const SCENE_BASS_PRESETS = [
	{
		"family": "seek",
		"kind": "bass-glitch",
		"effectId": "7620275300651273510",
		"name": "卡点故障",
		"resourceId": "7620275300651273510",
		"packageHash": "30604e26831ac7e87899d1604c89c96b",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_filter",
		"defaultValue": 0.3,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.8,
		"extraControls": [
			{
				"key": "effects_adjust_color",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_texture",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_noise",
				"defaultValue": 0.3,
			},
			{
				"key": "effects_adjust_sharpen",
				"defaultValue": 0.4,
			},
		],
		"fragment": {
			"file": "AmazingFeature/js/pp/LumiCustom/shaders/shaderFrag.js",
			"size": 3496,
			"sha256":
				"2405e591d673c394715e538ccdbce04b509e64a9d07b6a1747f8abe005f50df1",
		},
		"stages": [
			{
				"file": "AmazingFeature/js/pp/LumiCustom/CustomShaderPass.js",
				"size": 2156,
				"sha256":
					"1be1c1afab7d9e4fb8a2043230fadcb430c7ea309d5d0accf5b8c9949dcc74c6",
			},
			{
				"file": "AmazingFeature/js/audio/AudioTools.js",
				"size": 21380,
				"sha256":
					"6fe23a36561ca8a5ea3c93d44c4ce5144b03076be11befd3c44295ece01ed746",
			},
			{
				"file": "AmazingFeature/js/audio/AudioEffectTemplate.js",
				"size": 2947,
				"sha256":
					"74c09e4736e27262e5e29360739c23d3909286f0e1c9daa26086ae6f36680f88",
			},
			{
				"file": "AmazingFeature/js/audio/SpectrumManager.js",
				"size": 28803,
				"sha256":
					"7500588a6cf57542ad49206a90c404f13b0d1ffd98c1da46f8a75d022ea6c009",
			},
			{
				"file": "AmazingFeature/js/JSSys.js",
				"size": 4970,
				"sha256":
					"57b667c2ac2d84e9dd8924f1ddc6b2dc8c4b0e096b2e6960fe59ae269bf25393",
			},
			{
				"file": "AmazingFeature/js/ThreeJS/scriptScene.js",
				"size": 13718,
				"sha256":
					"c52168c1f4a799ebbd86fc96766a9385a5c7cb361e0642f5c49a4fe2e948089b",
			},
		],
		"textures": [],
	},
] as const;
