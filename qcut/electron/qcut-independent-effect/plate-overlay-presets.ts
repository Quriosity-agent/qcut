import type { VariantPreset } from "./plate-variants.js";
export const OVERLAY_PLATES: readonly VariantPreset[] = [
	{
		"family": "plate",
		"kind": "meteor",
		"name": "金色流星雨",
		"effectId": "7646324965221944601",
		"resourceId": "7646324965221944601",
		"packageHash": "1f85f01f3b916a00000db064ab8e3cc5",
		"category": "7729",
		"packed": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 1,
		"fps": 25.0,
		"frames": 78,
		"variants": [
			{
				"filename": "liuxing04.mp4",
				"size": 4413754,
				"sha256":
					"5d2849a5e8dae209dfbd2a3346f37e29337031a31a0901dfc400962db9186fca",
				"textureWidth": 1280,
				"textureHeight": 720,
				"ratios": [1, 16 / 9, 2, 4 / 3, 1.85, 2.35],
			},
			{
				"filename": "liuxing05.mp4",
				"size": 4435984,
				"sha256":
					"9cd527713c4eadccd090695686575d0560bff9bf60ac592e173045199a4b3013",
				"textureWidth": 720,
				"textureHeight": 1280,
				"frames": 76,
				"ratios": [1.125 / 2.436, 9 / 16, 3 / 4],
			},
		],
		"extraControls": [
			{
				"key": "effects_adjust_color",
				"defaultValue": 0.5,
			},
		],
	},
	{
		"family": "plate",
		"kind": "twinkle-star",
		"name": "闪烁星星",
		"effectId": "7533180817481174334",
		"resourceId": "7533180817481174334",
		"packageHash": "0d22496e93ab9b1004e5ab64feb22d88",
		"category": "7729",
		"packed": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"loop": true,
		"fps": 30.0,
		"frames": 90,
		"variants": [
			{
				"filename": "xx11.mp4",
				"size": 1235916,
				"sha256":
					"0ccd403f9c67e2cf6b379164a97be4a8612ab4c142b58c6f81c4fac4e32f0c8a",
				"textureWidth": 1020,
				"textureHeight": 510,
				"ratios": [1],
			},
			{
				"filename": "xx169.mp4",
				"size": 868850,
				"sha256":
					"2c260d89eb109b9581d0e33f2ec34b01ac31b75b334055cd9b66b4543f39ea9c",
				"textureWidth": 1020,
				"textureHeight": 288,
				"ratios": [16 / 9],
			},
			{
				"filename": "xx21.mp4",
				"size": 790599,
				"sha256":
					"dcc2fef4f3ebe3851d89534d739d3be7baefa72b1bc584adf7f351c65e66f009",
				"textureWidth": 1200,
				"textureHeight": 300,
				"ratios": [2],
			},
			{
				"filename": "xx34.mp4",
				"size": 1225580,
				"sha256":
					"55f63fb10ab8e2b8dd218cedb9e8f33e7121461b53da6a066da2eac0fdbf6c94",
				"textureWidth": 766,
				"textureHeight": 510,
				"ratios": [3 / 4],
			},
			{
				"filename": "xx43.mp4",
				"size": 971273,
				"sha256":
					"de87073117e75ac8e9fe35db172af58f82dbb4fe9739797f5e9a865034a3f65b",
				"textureWidth": 1020,
				"textureHeight": 384,
				"ratios": [4 / 3],
			},
			{
				"filename": "xx916.mp4",
				"size": 1104197,
				"sha256":
					"5342cd3797daeb8ec2c570c965ffb721268cacc0414ab2b016bf8bbe7f314410",
				"textureWidth": 574,
				"textureHeight": 510,
				"ratios": [9 / 16],
			},
		],
		"underlay": {
			"filename": "di.png",
			"size": 8107,
			"sha256":
				"fa317e793a6b5b4d9864620b85afb4ea8d7217bab7b05b632a6c4adce610aeac",
			"textureWidth": 512,
			"textureHeight": 512,
		},
	},
	{
		"family": "plate",
		"kind": "spring-disc",
		"name": "新春唱片",
		"effectId": "7458223206294360626",
		"resourceId": "7458223206294360626",
		"packageHash": "a1783c8c9c16e73e17e4752fa8e4518b",
		"category": "7735",
		"packed": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"cycleDuration": 2.84,
		"keyDuration": 2.84,
		"fps": 25.0,
		"frames": 71,
		"variants": [
			{
				"filename": "bg.mp4",
				"size": 1325835,
				"sha256":
					"356ac60a53c26276cb3373597c10ff84d345ac24e73aefc9d9f0acba96de64eb",
				"textureWidth": 800,
				"textureHeight": 400,
				"ratios": [1],
			},
			{
				"filename": "bg169.mp4",
				"size": 1341432,
				"sha256":
					"d2107283f80bd34e9adec51e7113928630d0e37e769f3d6a9d572fe92b34381a",
				"textureWidth": 1280,
				"textureHeight": 360,
				"ratios": [16 / 9],
			},
			{
				"filename": "bg916.mp4",
				"size": 1242750,
				"sha256":
					"4b40dc0eddfbad14797eed09c4dd3cf3888f18f4a568d394ed263eff6f2b1972",
				"textureWidth": 720,
				"textureHeight": 640,
				"ratios": [9 / 16],
			},
		],
	},
];
