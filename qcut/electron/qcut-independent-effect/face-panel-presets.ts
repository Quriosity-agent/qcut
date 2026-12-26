import type { PanelProfile } from "./face-panel.js";
export const PANEL_PROFILES: readonly PanelProfile[] = [
	{
		"family": "face-prop",
		"kind": "face-panel",
		"effectId": "7399498016597593384",
		"name": "彩色负片",
		"resourceId": "7035876641083494926",
		"packageHash": "680e725544e213988e3306b4b9a2f8c1",
		"category": "38501",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_size",
		"defaultValue": 0.4,
		"secondarySlider": "effects_adjust_speed",
		"secondaryDefault": 0.33,
		"layout": "negative",
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 3297,
			"sha256":
				"1225b6368771ee72bf57ebb77de77c685f07ff769cb969092c03614b48e15010",
		},
		"images": [
			{
				"segments": ["AmazingFeature", "seq", "test", "test1.png"],
				"size": 16257,
				"sha256":
					"03d60e3297176bd93bf6c379e267dc54054a8efd633fb045e6f08ceaefe474f2",
				"width": 366,
				"height": 650,
			},
			{
				"segments": ["AmazingFeature", "seq", "test", "test2.png"],
				"size": 8961,
				"sha256":
					"07cfdb9a58f30f7e5c4d1b87b8feb6b92a3b174cb451fe3bfd134996de1b6bac",
				"width": 394,
				"height": 700,
			},
			{
				"segments": ["AmazingFeature", "seq", "test", "test3.png"],
				"size": 7456,
				"sha256":
					"fca44474b3440d998222a2702a641f04c429957c282ff3de4155c8ce8a6d53ae",
				"width": 394,
				"height": 700,
			},
			{
				"segments": ["AmazingFeature", "seq", "test", "test4.png"],
				"size": 11168,
				"sha256":
					"3e42c8a982e0bb142f53a48550dc528816247b535ab9c4b160aec6e697acdf2d",
				"width": 394,
				"height": 700,
			},
		],
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"1edef37e8b5a1d9c0d9002644c80512b",
					"shaderGLES",
					"48e5b96aa13e4a57cec19cab8b8c6ed4.frag",
				],
				"size": 644,
				"sha256":
					"cc4d4ef46fb66ff94e974b071d1a857cbb120b583a3aaee956e2cbe1ac762b1f",
			},
		],
		"streams": [],
	},
	{
		"family": "face-prop",
		"kind": "face-panel",
		"effectId": "7395461199065926946",
		"name": "灵魂出走",
		"resourceId": "6994263736991093278",
		"packageHash": "b78e2e42d51b354ad3a2c9af04da43f1",
		"category": "31759",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.6,
		"extraControls": [
			{
				"key": "sticker",
				"defaultValue": 1,
			},
		],
		"streams": [
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/seq/blue1",
						"prefix": "blue1_",
						"digits": 3,
						"width": 720,
						"height": 1280,
						"frames": 30,
						"size": 359017,
						"sha256":
							"463b063c0447c92955369f82f0c75fd351864e4c929277459e0a7786ffa69ad1",
					},
				],
				"paletteAlpha": true,
			},
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/seq/blue2",
						"prefix": "blue2_",
						"digits": 3,
						"width": 720,
						"height": 1280,
						"frames": 30,
						"size": 277962,
						"sha256":
							"c9fe328b662d0c64f3d0188ae59d42fccddfaa603f38e4b746d4880fceaf25e1",
					},
				],
				"paletteAlpha": true,
			},
		],
		"layout": "spirit",
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 4610,
			"sha256":
				"8ee6b9bcbeb2c6c513225f18c37595928c4b288817958b3b27e192967fb37299",
		},
		"images": [],
		"shaders": [
			{
				"segments": ["AmazingFeature", "xshader", "CenterCrop.frag"],
				"size": 535,
				"sha256":
					"df236326560edad3d4c867ce8335eae0b2a8c51bd203045ba42578e35d041239",
			},
			{
				"segments": ["AmazingFeature", "xshader", "Fly.frag"],
				"size": 11519,
				"sha256":
					"7831c0264cc92b93a19f3c78692c280a0334fa5a78e100ff3ee38b56449a3476",
			},
			{
				"segments": ["AmazingFeature", "xshader", "Soul.frag"],
				"size": 609,
				"sha256":
					"d322e49b3f77c81b8be33ab6cd5dd69f0cf7d5b87aacc55640c21c94c6feb3a6",
			},
			{
				"segments": ["AmazingFeature", "xshader", "gles2_yvsong.frag"],
				"size": 336,
				"sha256":
					"b1dc51070f2e4dd0818e328fd87307ddb268d875deca63dd765572b641437e1a",
			},
		],
	},
];
