import { face } from "./lumi-face-profile.js";
export const MAGNIFIER_SPRITES = [
	face({
		"name": "圆圈放大镜",
		"effectId": "7525463171260239128",
		"resourceId": "7525463171260239128",
		"packageHash": "8d52b0e02d500a9ce34db9fb3ba75827",
		"vip": true,
		"defaultDurationMs": 3000,
		"category": "38501",
		"controls": [
			["size", 0.37],
			["horizontal_shift", 0.5],
			["vertical_shift", 0.5],
		],
		"weightedAlpha": true,
		"fps": 1,
		"sources": [
			{
				"directory": "AmazingFeature/resource/images",
				"prefix": "11~1",
				"width": 800,
				"height": 800,
				"frames": 1,
				"size": 18375,
				"sha256":
					"274869ad9e70c93cad0cd16d97d9cb3f6d438bf5825cbb0ad06a5450db59a7b1",
				"singleFile": true,
			},
			{
				"directory": "AmazingFeature/resource/images",
				"prefix": "11-3",
				"width": 1080,
				"height": 1080,
				"frames": 1,
				"size": 73409,
				"sha256":
					"3acc84829425f7dae2dfe07b2628446739e1159f11251b056375a0528f6b0821",
				"singleFile": true,
			},
		],
		"sprites": [
			{
				"source": 0,
				"x": [-40.33037037, -0.33037037, 39.66962963],
				"y": [-39.729166667, 0.270833333, 40.270833333],
				"scale": [4.26, 7.96, 14.26],
				"pivot": [0.5, 0.5],
				"angle": -0.0,
				"space": "camera",
			},
			{
				"source": 1,
				"x": [-40.33037037, -0.33037037, 39.66962963],
				"y": [-39.729166667, 0.270833333, 40.270833333],
				"scale": [4.26, 7.96, 14.26],
				"pivot": [0.5, 0.5],
				"angle": -0.0,
				"space": "camera",
			},
		],
		"magnifier": {
			"scale": 1.258,
			"shift": [-0.011111111111111112, -0.027083333333333334],
		},
	}),
];
