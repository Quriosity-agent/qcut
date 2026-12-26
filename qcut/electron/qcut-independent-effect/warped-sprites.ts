import { face, type LumiFaceProfile } from "./lumi-face-profile.js";
export const WARPED_SPRITES: readonly LumiFaceProfile[] = [
	face({
		"name": "老鼠人",
		"effectId": "7567271506963631422",
		"resourceId": "7567271506963631422",
		"packageHash": "b66c4437c98b5efc48fa0998cc23e8f7",
		"vip": true,
		"defaultDurationMs": 3000,
		"category": "31759",
		"controls": [
			["size", 0.5],
			["background_animation", 0.5],
			["horizontal_shift", 0.5],
			["vertical_shift", 0.55],
		],
		"weightedAlpha": true,
		"fps": 1,
		"sources": [
			{
				"directory": "AmazingFeature/resource/images",
				"prefix": "erduo-1",
				"width": 321,
				"height": 321,
				"frames": 1,
				"size": 48298,
				"sha256":
					"9363e1930167fb62f8f16244a825fefa99104641bc6f01c1db524873965d8048",
				"singleFile": true,
			},
			{
				"directory": "AmazingFeature/resource/images",
				"prefix": "erduo-3",
				"width": 312,
				"height": 312,
				"frames": 1,
				"size": 48158,
				"sha256":
					"1b5e5557933484c4004e0337566ed47ebf044f285ae3a287096492bd3d6b3b99",
				"singleFile": true,
			},
			{
				"directory": "AmazingFeature/resource/images",
				"prefix": "huxu-zuo",
				"width": 617,
				"height": 272,
				"frames": 1,
				"size": 15714,
				"sha256":
					"7a96d9b1d07b191cf54ad52973e17082b428bb8c7a5cb6bc2c6b47606ed0e1ec",
				"singleFile": true,
			},
		],
		"sprites": [
			{
				"source": 0,
				"x": [2.444444444, -1.555555556, -5.555555556],
				"y": [10.555555556, 3.344444444, -2.555555556],
				"scale": [0, 0.9, 1.8],
				"pivot": [0.5, 0.09722222222222222],
				"angle": 0.034906585,
				"space": "face",
			},
			{
				"source": 1,
				"x": [-2.855555556, 1.144444444, 5.144444444],
				"y": [10.555555556, 3.344444444, -2.555555556],
				"scale": [0, 0.9, 1.8],
				"pivot": [0.5, 0.09722222222222222],
				"angle": -0.034906585,
				"space": "face",
			},
			{
				"source": 2,
				"x": [-0.111111111, -0.111111111, -0.111111111],
				"y": [-1.333333333, -1.333333333, -1.333333333],
				"scale": [2.8, 2.8, 2.8],
				"pivot": [0.5, 0.09722222222222222],
				"angle": -0.0,
				"space": "face",
			},
		],
		"warp": {
			"input": 104,
			"strength": 0.99,
			"boundary": {
				"size": 84110,
				"sha256":
					"1bc1bc974b32656c79baad74998a7f94706ced2b974e23ab6b55e892e2f50d30",
			},
			"organ": {
				"size": 51899,
				"sha256":
					"91a7df793c9453444b86791bcc5db4daec0696de34b49ba96a8d8a78807f9ce2",
			},
		},
	}),
	face({
		"name": "搞怪小明",
		"effectId": "7554725080220110105",
		"resourceId": "7554725080220110105",
		"packageHash": "6452a7d3c8254284d0d00b599152afee",
		"vip": true,
		"defaultDurationMs": 3000,
		"category": "31759",
		"controls": [
			["intensity", 0.5],
			["size", 0.5],
		],
		"weightedAlpha": true,
		"fps": 1,
		"sources": [
			{
				"directory": "AmazingFeature/resource/images",
				"prefix": "mz",
				"width": 1536,
				"height": 2048,
				"frames": 1,
				"size": 1572595,
				"sha256":
					"3c4ec207ae08f1b5d49a92c4b03e073d36e7328d988a9c90ce300c153cc8d876",
				"singleFile": true,
			},
			{
				"directory": "AmazingFeature/resource/images",
				"prefix": "zzb",
				"width": 400,
				"height": 400,
				"frames": 1,
				"size": 79775,
				"sha256":
					"93efaaf28a12b38dfc495093c1d322a331f11ca87770d71d111e5069d017559b",
				"singleFile": true,
			},
		],
		"sprites": [
			{
				"source": 0,
				"x": [0.0875, 0.0875, 0.0875],
				"y": [3.2, 3.2, 3.2],
				"scale": [0, 4.3, 8.6],
				"pivot": [0.5, 0.4041666666666667],
				"angle": -0.0,
				"space": "face",
			},
			{
				"source": 1,
				"x": [-0.34375, -0.34375, -0.34375],
				"y": [-0.744444444, -0.744444444, -0.744444444],
				"scale": [2.9, 2.9, 2.9],
				"pivot": [0.48046875, 0.4986111111111111],
				"angle": -0.0,
				"space": "face",
			},
		],
		"warp": {
			"input": 216,
			"strength": 1,
			"adjustIntensity": true,
			"boundary": {
				"size": 71210,
				"sha256":
					"ba77259a92db14aaf164dd33547c5626d1898c1221a2a28d581cbfb4f2b8d7bc",
			},
			"organ": {
				"size": 36839,
				"sha256":
					"496a33326e2a73b868225b6a1dede630fec1d262ba42c36635b9ede62cf74eda",
			},
		},
	}),
];
