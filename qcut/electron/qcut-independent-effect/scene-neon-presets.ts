export const SCENE_NEON_PRESETS = [
	{
		"family": "seek",
		"kind": "neon-countdown",
		"effectId": "7658244435569954058",
		"name": "霓虹倒数",
		"resourceId": "7658244435569954058",
		"packageHash": "b460b63d662b511f9b30d164b11cbd64",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.5,
		"fragment": {
			"file": "AmazingFeature/js/ThreeJS/scriptScene.js",
			"size": 34567,
			"sha256":
				"78d0deffcbb31f4af091c974eb6206d0e150e4c4f4eb7794a02a281abf88c7cd",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/js/pp/LumiChromaticAberration/shaders/shaderFrag.js",
				"size": 1050,
				"sha256":
					"e9965ef2ee4672e3ac1f488f95ba8fd16cd537cfdf78e407754f8c332dcde2de",
			},
			{
				"file":
					"AmazingFeature/js/pp/LumiChromaticAberration/ChromaticAberrationShaderPass.js",
				"size": 2510,
				"sha256":
					"6ffac2be37d12d8aac88b33767bfd1a5d687a50035c8529afa34680bd4d2b84e",
			},
			{
				"file": "AmazingFeature/js/ThreeJS/customEasings.js",
				"size": 18420,
				"sha256":
					"685be76aeb619e2b0c37784e1a3decc7ddba3c80db88c5752486d0829784ff31",
			},
			{
				"file": "AmazingFeature/js/ThreeJS/tween.js",
				"size": 19203,
				"sha256":
					"f3d7755ba569db07b4edc973841b87f6fce59a2d67debeb20996ddffcc8c5486",
			},
			{
				"file": "AmazingFeature/js/JSSys.js",
				"size": 3614,
				"sha256":
					"18546fb939f22100284d22eeb40f9f57aa8291ee6d4763d711ced03a9b2ed815",
			},
		],
		"textures": [],
	},
] as const;
