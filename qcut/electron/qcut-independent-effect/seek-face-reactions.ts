import type { SeekFaceProfile } from "./seek-face.js";
export const FACE_REACTIONS: readonly SeekFaceProfile[] = [
	{
		"family": "face-prop",
		"kind": "seek-face",
		"effectId": "7395461447293160756",
		"name": "气炸了",
		"resourceId": "7026548629498237454",
		"packageHash": "da2c4ccca09ec590d5ea756b6b89fdf7",
		"category": "31759",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_size",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_vertical_shift",
		"secondaryDefault": 0.5,
		"rig": {
			"anchor": "burst",
			"offset": [0, 1.63383, 0],
			"scale": [8.672738, 8.672738],
			"size": [0.6, 1.1, 1.6],
			"clipOrigin": 0.4,
		},
		"streams": [
			{
				"fps": 16,
				"paletteAlpha": true,
				"strips": [
					{
						"directory": "AmazingFeature/seq/QZvb",
						"prefix": "QZvb_",
						"digits": 1,
						"width": 500,
						"height": 500,
						"frames": 25,
						"size": 1704613,
						"sha256":
							"19cde16f3d6965487b9e79fd6f693a4a1b8f404973e947ee1834be6019cdc66e",
					},
				],
			},
		],
	},
	{
		"family": "face-prop",
		"kind": "seek-face",
		"effectId": "7395460374868348175",
		"name": "心动",
		"resourceId": "6986186073814602277",
		"packageHash": "6503b8ca1b73bb0a3281a97dfa8ece0b",
		"category": "31759",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0.5,
		"extraControls": [
			{ "key": "effects_adjust_vertical_shift", "defaultValue": 0.75 },
		],
		"rig": {
			"anchor": "heart",
			"offset": [-0.2, 1.8, -0.8],
			"scale": [7.2, 7.8],
		},
		"streams": [
			{
				"fps": 16,
				"paletteAlpha": true,
				"strips": [
					{
						"directory": "AmazingFeature/seq/ax",
						"prefix": "ax",
						"digits": 1,
						"width": 560,
						"height": 478,
						"frames": 48,
						"size": 2469251,
						"sha256":
							"a58f4f17b0a92b240e758f8af231496f69432690462f27708ea9007888b22fc2",
					},
				],
			},
		],
	},
	{
		"family": "face-prop",
		"kind": "seek-face",
		"effectId": "7395460910015368448",
		"name": "打脸",
		"resourceId": "6992915114051506725",
		"packageHash": "06eb77ded1a5014c86fb99e82eff0c82",
		"category": "31759",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0.5,
		"extraControls": [
			{ "key": "effects_adjust_vertical_shift", "defaultValue": 0.5 },
		],
		"rig": { "anchor": "slap", "offset": [1.8, -1, 0], "scale": [3, 3] },
		"streams": [
			{
				"fps": 16,
				"paletteAlpha": true,
				"strips": [
					{
						"directory": "AmazingFeature/seq/szy_2",
						"prefix": "szy_",
						"digits": 1,
						"width": 580,
						"height": 706,
						"frames": 31,
						"size": 1082370,
						"sha256":
							"72797f45530526affb9df3b53da3405ab83bf9e4c4d80ce3403808d24e01bf2b",
					},
				],
				"hold": true,
			},
			{
				"fps": 18,
				"paletteAlpha": true,
				"strips": [
					{
						"directory": "AmazingFeature/seq/dl1",
						"prefix": "dl1_",
						"digits": 1,
						"width": 769,
						"height": 803,
						"frames": 17,
						"size": 517199,
						"sha256":
							"8be70e5fc806458611176caac431cd0859f5a595e7e8467b7a1057514f85ae70",
					},
				],
				"hold": true,
			},
		],
	},
];
