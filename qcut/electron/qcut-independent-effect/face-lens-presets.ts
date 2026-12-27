import { FACE_SPIN } from "./face-spin-presets.js";
import { FACE_LEAK } from "./face-leak-presets.js";
import { FACE_STRETCH } from "./face-stretch-presets.js";
import { FACE_ZOOM_BURST } from "./face-zoom-burst-presets.js";
export const FACE_LENSES = [
	...FACE_ZOOM_BURST,
	...FACE_STRETCH,
	...FACE_LEAK,
	...FACE_SPIN,
	{
		"family": "portrait-effect",
		"kind": "face-lens",
		"effectId": "7395461499533282594",
		"name": "大头",
		"resourceId": "6986556887818834462",
		"packageHash": "7e0a01d6f00da9d30e3583cb16213728",
		"category": "31759",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_range",
		"secondaryDefault": 0.5,
		"extraControls": [
			{ "key": "effects_adjust_intensity", "defaultValue": 0.5 },
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 5225,
			"sha256":
				"ab65e86826cbead416d714c2821f4a5e5be99f6f8d2b48bf9b654ac021699b9c",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"56cb20a5146a4c5a12d229f3c7066bab",
					"shaderGLES",
					"a689ca120929c9b579844d315a66dd7f.frag",
				],
				"size": 962,
				"sha256":
					"6cf3174dcb1f32120aebb01d0078d597471b7aad0e91cddb907e2be0e5fcf086",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"0173231ae68d0031eb5d4336fd31631f",
					"shaderGLES",
					"e154ecfd99ba18dcbcb5fa27b4398f6c.frag",
				],
				"size": 968,
				"sha256":
					"7836d07ff9df296dc537c4998a06b3a913abda8d62a58c9905fb046beb06fd70",
			},
		],
		"layout": "enlarge",
	},
	{
		"family": "portrait-effect",
		"kind": "face-lens",
		"effectId": "7395461717322386728",
		"name": "机灵怪",
		"resourceId": "7158373218724614664",
		"packageHash": "3aa5a6e68517ac5589c1976ed3b37f2c",
		"category": "31759",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "",
		"defaultValue": 0,
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 5577,
			"sha256":
				"a9e1ee651e2527419666386fb345b8b68c9cbdc93ff97002669470f54c8ceac6",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"82c0a4183d24509e1c16f4ea50396241",
					"shaderGLES",
					"13ddf8f22b48d7409cd6cc6ae9a3e525.frag",
				],
				"size": 27076,
				"sha256":
					"4f195300edbb05a6381802332f4c3a5e875e1f1c49fe316460d1817e93d6a866",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"81e52ca415704f9b2fe8a6470ce9a7b5",
					"shaderGLES",
					"73dfb0a822e0fc4bdab31d064ac47171.frag",
				],
				"size": 25593,
				"sha256":
					"0bb161e6a52151bf67a40660158bcdf65c35f4042f5416946b8a7bce40092d18",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"cb714dfe8cbd2ac345240090e5de2392",
					"shaderGLES",
					"ff48b679792a06ca96b86ef752a492bd.frag",
				],
				"size": 857,
				"sha256":
					"0b8a2533452e1437f1d5ab06a3f8e336c97ff71f316b3e5c12eb8ccf86f16633",
			},
		],
		"layout": "features",
		"images": [
			{
				"segments": ["AmazingFeature", "image", "mask.png"],
				"size": 255893,
				"sha256":
					"614909414a11c157bcf3f8f7eecc50dff01e73ec6552190dee841a4ad0743841",
				"width": 1113,
				"height": 954,
			},
			{
				"segments": ["AmazingFeature", "image", "mask_nose.png"],
				"size": 8862,
				"sha256":
					"0ab01eb5fe36a021552a5638bbc33a65ed487db8f7860b721f9ee5f426cefbe9",
				"width": 500,
				"height": 500,
			},
			{
				"segments": ["AmazingFeature", "image", "filter.png"],
				"size": 169066,
				"sha256":
					"17c0aa493a5d1b4b61f7d44073361cdb14650f3e473aa397dd0149ad96703526",
				"width": 512,
				"height": 512,
			},
		],
	},
] as const;
