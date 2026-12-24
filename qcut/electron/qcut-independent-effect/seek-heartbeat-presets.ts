export const SEEK_HEARTBEAT_PRESETS = [
	{
		"family": "seek",
		"kind": "heartbeat-two",
		"effectId": "7399492040968408355",
		"name": "心跳 II",
		"resourceId": "7140620970934407693",
		"packageHash": "675de29ff657474fa234530adb0cd43d",
		"category": "7730",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_background_animation",
				"defaultValue": 0.33,
			},
			{
				"key": "effects_adjust_luminance",
				"defaultValue": 0.6,
			},
			{
				"key": "effects_adjust_distortion",
				"defaultValue": 0.7,
			},
			{
				"key": "effects_adjust_horizontal_chromatic",
				"defaultValue": 0.36,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/28e8ab8b11f6e0755a731e0faad1a183/shaderGLES/982fb43323f2e0dea07f2aec9bd864df.frag",
			"size": 1732,
			"sha256":
				"7a682a65a6f069a089759e0a901839a7b50c7abdeb6acd593ee6d8a53316998a",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/49a7b51d69aacadd2ff734f140a1bd3d/shaderGLES/fe9b4b827fe1f0140019b630beb9596d.frag",
				"size": 1600,
				"sha256":
					"c0fd05b8fc5cedde662362b9e9e201a32bad017682e29e85ddd0ce5bdf3e8672",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/5a2e4c664148eda01ad1aef11f90c998/shaderGLES/9dc230195c76a6bde8a56a689c99baaf.frag",
				"size": 1215,
				"sha256":
					"6a26ab4aad872936db977003746f12a319acc6ff63bdbd57fd7f75e59f4fbb8a",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/db1a8188e20fb0896586dc5043d8504d/shaderGLES/0b0b8164e971bd8384197b328ec187a5.frag",
				"size": 13867,
				"sha256":
					"5eddb29b75a04cfdf19cd507fbccea8373ce0bd380d59547d785c8964f5a37f9",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/9b38ca7dda4dee2dc615ad6f98024719/shaderGLES/82098249a26aecfc0050a0f7b9e015de.frag",
				"size": 1142,
				"sha256":
					"dca47eb2ba952a9404be79b84a6ff470de1355b17de5f1393a7aa50ceb212c56",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/05d45bdd6df076f0c11f7ae2a8d47e2a/shaderGLES/2ad470ba48df7709908099f80550bb84.frag",
				"size": 1564,
				"sha256":
					"6090fc4fa39dfe428e7188c0619b5f8ee4644ca46a1a08fa2d2f6219584cde27",
			},
		],
		"textures": [],
		"animation": {
			"file": "AmazingFeature/lua/SeekModeScript.lua",
			"size": 80220,
			"sha256":
				"c62bce166e12a6fc4b119841eaa9be027c4c1f3e781bdd5225089ca1bbabe0fa",
		},
	},
] as const;
