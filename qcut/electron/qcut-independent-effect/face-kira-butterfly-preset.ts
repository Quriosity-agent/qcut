import type { MaskProfile } from "./face-mask.js";
export const KIRA_BUTTERFLY: MaskProfile = {
	"family": "face-prop",
	"kind": "face-mask",
	"effectId": "7399493519838072099",
	"name": "迷醉蝴蝶",
	"resourceId": "7090442428859027999",
	"packageHash": "08f1ceba06fcc0e25a1342bc243a549d",
	"category": "5913750",
	"vip": true,
	"defaultDurationMs": 3000,
	"requiresMatte": false,
	"slider": "effects_adjust_filter",
	"defaultValue": 0.6,
	"secondarySlider": "effects_adjust_number",
	"secondaryDefault": 0.3,
	"extraControls": [
		{
			"key": "sticker",
			"defaultValue": 1,
		},
		{
			"key": "effects_adjust_horizontal_shift",
			"defaultValue": 0,
		},
		{
			"key": "effects_adjust_vertical_shift",
			"defaultValue": 0,
		},
	],
	"layout": "kira-butterfly",
	"mesh": {
		"segments": ["AmazingFeature", "mesh", "mask_faceuv22994_mesh.mesh"],
		"size": 45320,
		"sha256":
			"c50215b8e63b9e09236f144568a1c5b123a19136cb835174574dddef5108f13e",
	},
	"scripts": [
		{
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 11201,
			"sha256":
				"44b615aba8386910e217297c8587229fde275ce764a377c82c26cc0462e44885",
		},
		{
			"segments": ["AmazingFeature", "seq", "hudie", "hudie.seq"],
			"size": 7303,
			"sha256":
				"f191ead46267290a308aead47d2588df01d1b560c3f755cb23992dc1739b52b0",
		},
	],
	"shaders": [
		{
			"segments": ["AmazingFeature", "xshader", "gles2_anlrol.frag"],
			"size": 865,
			"sha256":
				"6b0b174ab2dbbf7872bc5fd11a2cc8e5eaf9d3b2efba9b509eb2ed06ce19a118",
		},
		{
			"segments": ["AmazingFeature", "xshader", "filter.frag"],
			"size": 898,
			"sha256":
				"c0ddd99abfe602281a7f3260bcbfb70ddd4932a7e62b049acbb5a4061dd5239e",
		},
		{
			"segments": ["AmazingFeature", "xshader", "findEdge.vert"],
			"size": 1236,
			"sha256":
				"4a73c18dc80b5d666b90164e546e1c7102c9d84154452b1f9543203a1277d513",
		},
		{
			"segments": ["AmazingFeature", "xshader", "findEdge.frag"],
			"size": 1570,
			"sha256":
				"64c32f2722f4df7435a5e58caaf8b82d4a73c30319804c53d7e855ef8e56e734",
		},
		{
			"segments": ["AmazingFeature", "xshader", "gaussBlur.vert"],
			"size": 1339,
			"sha256":
				"8aad7bda17361d57ea1e74c52f5c112354c7dbf528483043cfc7c83ddb550311",
		},
		{
			"segments": ["AmazingFeature", "xshader", "gaussBlur.frag"],
			"size": 1269,
			"sha256":
				"c52776f90820eaf4453571335a4305e78614e51dc57e2d1b97c01f0e409f6404",
		},
		{
			"segments": ["AmazingFeature", "xshader", "merge.frag"],
			"size": 1127,
			"sha256":
				"e3eb53011bd3b56c654c563a9b50562ca10073acde5111e0730c548400efd66c",
		},
		{
			"segments": ["AmazingFeature", "xshader", "ortonEffectC.frag"],
			"size": 2169,
			"sha256":
				"c8cce34564d9b9be5ffb4f9b5a1ba88b71353eb850f07298f6216cbf78ca39bd",
		},
		{
			"segments": ["AmazingFeature", "xshader", "grain.frag"],
			"size": 2580,
			"sha256":
				"aea24f3c5de20494088cd098a310091b727c7a88b817e01f56c6c2f5c441e5ba",
		},
		{
			"segments": ["AmazingFeature", "xshader", "colord.frag"],
			"size": 1330,
			"sha256":
				"770277292d086ee4d6fb002975afcc420d63e91e9c96b89021841a0e0f481cb8",
		},
		{
			"segments": ["AmazingFeature", "xshader", "quad1.vert"],
			"size": 2656,
			"sha256":
				"035b1839cc802064dd31038acca6adb5ef6a3c6d065078142afb9da07eb23d94",
		},
		{
			"segments": ["AmazingFeature", "xshader", "quad1.frag"],
			"size": 959,
			"sha256":
				"eabc0a22f916d681013c0592c6ff82ffa377a2472d1dcb0120eb7cc1159ab0b5",
		},
		{
			"segments": ["AmazingFeature", "xshader", "blend.frag"],
			"size": 873,
			"sha256":
				"21fe7c68bee71bd3f48c5ac8527f4b9672d568dbd8037bbda56925f76acdb7f6",
		},
	],
	"images": [
		{
			"segments": ["AmazingFeature", "image", "mask.png"],
			"size": 6271,
			"sha256":
				"91489c40a917c26e3c7fc3c7f33e38bf814a8d75f0c5a41cedcc3fc6f3426888",
			"width": 300,
			"height": 300,
		},
		{
			"segments": ["AmazingFeature", "image", "filter0.png"],
			"size": 247943,
			"sha256":
				"bf07eb3e12b8b1bf96b1708aef8bc959b66a47233c8e8e8bc4895324a5f37b91",
			"width": 512,
			"height": 512,
		},
		{
			"segments": ["AmazingFeature", "image", "filter1.png"],
			"size": 191407,
			"sha256":
				"a5eff545a583c21be7bcd855294eaad05a150bcc8870256a097646ea56b45146",
			"width": 512,
			"height": 512,
		},
		{
			"segments": ["AmazingFeature", "image", "grain512x512.png"],
			"size": 390605,
			"sha256":
				"664aad9a270a0adffe753d41ea1e3cf0dfd9369b8031193048dd270d3a39e309",
			"width": 512,
			"height": 512,
		},
		{
			"segments": ["AmazingFeature", "image", "T_Random128x64.png"],
			"size": 9166,
			"sha256":
				"8c99af2e8a634df39abb1b4ee48099b22c6e2e486aae2527e2a5934b7a13f025",
			"width": 128,
			"height": 64,
		},
		{
			"segments": ["AmazingFeature", "image", "kira1.png"],
			"size": 35174,
			"sha256":
				"69d1246ec0b48a43b61f4fb496a485b7b359ea6c78033ee2447d360a2d5d049c",
			"width": 512,
			"height": 512,
		},
	],
	"streams": [
		{
			"fps": 30,
			"strips": [
				{
					"directory": "AmazingFeature/seq/hudie",
					"prefix": "hudie_",
					"startIndex": 0,
					"frames": 21,
					"digits": 3,
					"size": 2262425,
					"sha256":
						"c4c2bef9a391a7355010e72bf98e6bd2abd55a58bb8f8ad2449c8521e58f01e5",
					"width": 1000,
					"height": 1000,
				},
			],
		},
	],
};
