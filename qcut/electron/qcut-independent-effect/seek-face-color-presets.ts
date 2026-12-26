import type { SeekFaceProfile } from "./seek-face.js";
export const FACE_COLOR_PRESETS: readonly SeekFaceProfile[] = [
	{
		"family": "face-prop",
		"kind": "seek-face",
		"effectId": "7399497638657248552",
		"name": "潮流入侵",
		"resourceId": "7039588403897176583",
		"packageHash": "504a5dc23d77853d70c4c07b0b3bbd2a",
		"category": "38501",
		"vip": false,
		"defaultDurationMs": 30000,
		"requiresMatte": false,
		"slider": "effects_adjust_size",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_speed",
		"secondaryDefault": 0.33,
		"extraControls": [
			{
				"key": "effects_adjust_color",
				"defaultValue": 0.33,
			},
			{
				"key": "effects_adjust_vertical_shift",
				"defaultValue": 0.5,
			},
		],
		"streams": [
			{
				"fps": 16,
				"strips": [
					{
						"directory": "AmazingFeature/seq/Untitled_4",
						"prefix": "",
						"digits": 3,
						"width": 720,
						"height": 276,
						"frames": 20,
						"size": 748777,
						"sha256":
							"2f694af3ff6ccc3c59b34b5fd4f94f3bb4017a893322a0db2682d00bc3123925",
					},
				],
			},
			{
				"fps": 16,
				"strips": [
					{
						"directory": "AmazingFeature/seq/Untitled_5",
						"prefix": "000",
						"digits": 1,
						"width": 720,
						"height": 276,
						"frames": 1,
						"size": 30407,
						"sha256":
							"00b8767d281f20b243a6b0caaf90c9d5195a62f54ba5fe0c8815f43dfbbba8b9",
						"singleFile": true,
					},
				],
			},
			{
				"fps": 1,
				"strips": [
					{
						"directory": "AmazingFeature/image",
						"prefix": "hou",
						"digits": 1,
						"width": 300,
						"height": 1,
						"frames": 1,
						"size": 333,
						"sha256":
							"d40977f8fa8294745e3e93f782f424f424a6eca92683ba78d53c2983166108e8",
						"singleFile": true,
					},
				],
			},
			{
				"fps": 1,
				"strips": [
					{
						"directory": "AmazingFeature/image",
						"prefix": "qian",
						"digits": 1,
						"width": 300,
						"height": 1,
						"frames": 1,
						"size": 257,
						"sha256":
							"10b5a207bbae2c2b53bcf10616c2f350ce95c8904f0258c641e66a2202c620f1",
						"singleFile": true,
					},
				],
			},
		],
		"rig": {
			"anchor": "lettering",
			"detector": "compact",
			"offset": [-0.4, -1.1, 1.09],
			"scale": [5.2, 5.2],
			"size": [0.5, 1, 3.75],
			"follow": [-0.02011, -0.18053],
		},
	},
	{
		"family": "face-prop",
		"kind": "seek-face",
		"effectId": "7399498872696868148",
		"name": "恶魔印记",
		"resourceId": "7000647554337608222",
		"packageHash": "0525750b46521e58d29c1b4543939591",
		"category": "34205",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_size",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_color",
		"secondaryDefault": 1,
		"streams": [
			{
				"fps": 16,
				"strips": [
					{
						"directory": "cleanAvatar3D/seq/4-jiao",
						"prefix": "4-jiao_",
						"digits": 5,
						"width": 136,
						"height": 136,
						"frames": 31,
						"size": 179311,
						"sha256":
							"27bcde70c9723bcf44855a9ffca9fd0fea1d537235e17d6b4709767ff9f82c3b",
					},
				],
				"paletteAlpha": true,
			},
		],
		"rig": {
			"anchor": "flame",
			"offset": [0, 4, 0],
			"scale": [1, 1],
			"size": [0.5, 3.5, 6.5],
		},
	},
	{
		"family": "face-prop",
		"kind": "seek-face",
		"effectId": "7399498759706610979",
		"name": "恶灵骑士",
		"resourceId": "7000301210993431053",
		"packageHash": "801eba533c9a1f664bc50948f569f40c",
		"category": "34205",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_size",
		"defaultValue": 1,
		"secondarySlider": "effects_adjust_color",
		"secondaryDefault": 1,
		"streams": [
			{
				"fps": 16,
				"strips": [
					{
						"directory": "cleanAvatar3D/seq/3-kulou_2",
						"prefix": "3-kulou_",
						"digits": 5,
						"width": 217,
						"height": 291,
						"frames": 32,
						"size": 409470,
						"sha256":
							"26e543f9dff38fa96bccd9707b1798c1d9c8cdb30bc7dd3662a77d5e9a34c025",
						"startIndex": 71,
					},
				],
				"paletteAlpha": true,
				"hold": true,
			},
		],
		"rig": {
			"anchor": "flame",
			"offset": [0, 0, 0],
			"scale": [1, 1.2],
			"size": [0.5, 5.5, 10.5],
			"rise": 0.5,
		},
	},
	{
		"family": "face-prop",
		"kind": "seek-face",
		"effectId": "7399498249247165748",
		"name": "视线遮挡",
		"resourceId": "7034507846305714696",
		"packageHash": "77a839f2036fbe3450ff82b221045700",
		"category": "38501",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0,
		"secondarySlider": "effects_adjust_color",
		"secondaryDefault": 0,
		"extraControls": [
			{
				"key": "effects_adjust_vertical_shift",
				"defaultValue": 0.5,
			},
		],
		"streams": [
			{
				"fps": 1,
				"strips": [
					{
						"directory": "AmazingFeature/image",
						"prefix": "colorbar",
						"digits": 1,
						"width": 608,
						"height": 3,
						"frames": 1,
						"size": 571,
						"sha256":
							"2049039ae1d82b9020a1a6490f35ad35a1c17a61aae62bf1502d2f35a7dd56a0",
						"singleFile": true,
					},
				],
			},
		],
		"rig": {
			"anchor": "eye-bar",
			"offset": [0, 0.556, 0],
			"scale": [3.8, 0.7],
		},
	},
	{
		"family": "face-prop",
		"kind": "seek-face",
		"effectId": "7399498343891619124",
		"name": "弥散流光",
		"resourceId": "7034508334157795876",
		"packageHash": "5a723d25fd177aad68cb259984925f78",
		"category": "38501",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_noise",
		"secondaryDefault": 1,
		"extraControls": [
			{
				"key": "effects_adjust_background_animation",
				"defaultValue": 1,
			},
			{
				"key": "effects_adjust_vertical_shift",
				"defaultValue": 0,
			},
		],
		"streams": [
			{
				"fps": 1,
				"strips": [
					{
						"directory": "AmazingFeature/image",
						"prefix": "colorbar",
						"digits": 1,
						"width": 608,
						"height": 3,
						"frames": 1,
						"size": 571,
						"sha256":
							"2049039ae1d82b9020a1a6490f35ad35a1c17a61aae62bf1502d2f35a7dd56a0",
						"singleFile": true,
					},
				],
			},
		],
		"rig": {
			"anchor": "light-bar",
			"offset": [0, 0.556, 0],
			"scale": [3.8, 1.1],
		},
	},
];
