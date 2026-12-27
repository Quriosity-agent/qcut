import type { FittedProfile } from "./face-fit.js";
export const FITTED_FACES: readonly FittedProfile[] = [
	{
		"family": "face-prop",
		"kind": "face-fit",
		"effectId": "7399498677787577600",
		"name": "鼻血",
		"resourceId": "7153900212623249950",
		"packageHash": "cb44bf889a8728674c086e7c3652ad9d",
		"category": "40042",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_intensity",
		"defaultValue": 1,
		"layout": "blood",
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 2389,
			"sha256":
				"5c5436a1878b9bf59a983732a0d0cb7c14a9e123bafb8e161cb73ea166da81e6",
		},
		"mesh": {
			"segments": ["AmazingFeature", "face3d_ihez_1664264761.mesh"],
			"size": 100976,
			"sha256":
				"c5519332273d2f6bc37037591734d6ea5dbbbb817174911f9c13e511efe7302d",
		},
		"image": {
			"segments": [
				"AmazingFeature",
				"image",
				"face_3d_sticker_tex_tfmz_1665132413.png",
			],
			"size": 30115,
			"sha256":
				"5553f51f73cbe93d31216e9cbbedc55c79ab2de7d2d9652defbc8717510c83ce",
			"width": 1024,
			"height": 1024,
		},
		"streams": [],
		"lips": {
			"mesh": {
				"segments": [
					"AmazingFeature",
					"mesh",
					"lipsKeypointFaceU_V2_irkl_1665132391.mesh",
				],
				"size": 45488,
				"sha256":
					"0bda6756a1d214a29f1829afbdc1903657a6e5f452f001186d9dc8c1d54bcd88",
			},
			"open": {
				"segments": ["AmazingFeature", "image", "lips0000_gidr_1664267104.png"],
				"size": 24047,
				"sha256":
					"178c3b2d5fc65bfce40409339266995c466921866ff608e46c6a1b4a403655b0",
			},
			"closed": {
				"segments": ["AmazingFeature", "image", "lips0001_eqbr_1664267104.png"],
				"size": 29509,
				"sha256":
					"c14381a3e35e13a6a07e0264803d45fc85ab6ec9ac89211aa63866107f34d351",
			},
		},
	},
	{
		"family": "face-prop",
		"kind": "face-fit",
		"effectId": "7399498359142239528",
		"name": "手印涂抹",
		"resourceId": "7153950763348136478",
		"packageHash": "9913b3733e3dbf4ce4aa3af60cebb520",
		"category": "40042",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_intensity",
		"defaultValue": 1,
		"layout": "hand",
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 2389,
			"sha256":
				"5c5436a1878b9bf59a983732a0d0cb7c14a9e123bafb8e161cb73ea166da81e6",
		},
		"mesh": {
			"segments": ["AmazingFeature", "face3d_ihez_1664264761.mesh"],
			"size": 100976,
			"sha256":
				"386e7120eec8f3640014da3f62c32cf82521789076bb1bb0d5cb874feafad584",
		},
		"image": {
			"segments": [
				"AmazingFeature",
				"image",
				"face_3d_sticker_tex_tfmz_1665132413.png",
			],
			"size": 18824,
			"sha256":
				"a270f1a506eb3cd8738dfc12964820e07fe582517f4756099ab86a54a9f48c3f",
			"width": 512,
			"height": 512,
		},
		"streams": [],
	},
];
