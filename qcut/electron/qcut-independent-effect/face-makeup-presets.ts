import type { EyeMakeupProfile } from "./face-makeup.js";
const shared = {
	"mask": {
		"segments": [
			"AmazingFeature_makeup2",
			"mesh",
			"maskV2FaceU_V2_rbgf_1704944378.mesh",
		],
		"size": 45481,
		"sha256":
			"eb64052fa5b8afa69891d91d6ec505bacb8443e562e451709e7b35532d544080",
	},
	"eye": {
		"segments": [
			"AmazingFeature_makeup2",
			"mesh",
			"eyePartFaceU_V2_qmzl_1704944378.mesh",
		],
		"size": 35241,
		"sha256":
			"c02e590f26e364b4711de2657a548e73d845c7ecc6279255d6fc7675aede0629",
	},
	"script": {
		"segments": [
			"AmazingFeature_makeup2",
			"lua",
			"EffectFaceMakeupSystemScript.lua",
		],
		"size": 3606,
		"sha256":
			"99198106b53c1c681ddba1cff7ba18073a0101186cf84f97495dcdb267ba10b0",
	},
};
export const EYE_MAKEUP: readonly EyeMakeupProfile[] = [
	{
		...shared,
		"family": "face-prop",
		"kind": "face-eye-makeup",
		"effectId": "7395461664146984232",
		"resourceId": "7330555999801053746",
		"name": "熬夜冠军",
		"packageHash": "55a1329eba174f6392e46337105027cb",
		"category": "31759",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_texture",
		"defaultValue": 0.8,
		"streams": [],
		"scene": {
			"directory": "AmazingFeature_reshape2d",
			"size": 224377,
			"sha256":
				"e3c409724491e40e85bded9e55587cfd06d1897be74ad7a15138e42fca1ea49f",
		},
		"images": [
			{
				"segments": [
					"AmazingFeature_makeup2",
					"image",
					"fhkffllo_1704685095_fdch_1704943608.png",
				],
				"size": 76055,
				"sha256":
					"438cfd402ba27fd9147112ec441c83150481d3b1ec22ac30f82ae7c678b915ae",
				"width": 900,
				"height": 460,
			},
			{
				"segments": [
					"AmazingFeature_makeup2",
					"image",
					"daywhqom_1704685104_kivv_1704943606.png",
				],
				"size": 52514,
				"sha256":
					"51915b32d286b4486dc0e4c3bb5693c2ac4117a0096efb6c07999e7bca558f19",
				"width": 700,
				"height": 700,
			},
		],
	},
	{
		...shared,
		"family": "face-prop",
		"kind": "face-eye-makeup",
		"effectId": "7395461538603158819",
		"resourceId": "7322382230930592266",
		"name": "有事吗？",
		"packageHash": "9d264e4db7f76473b7c7b8afb3dc530e",
		"category": "31759",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_texture",
		"defaultValue": 0.8,
		"streams": [
			{
				"fps": 4,
				"paletteAlpha": true,
				"hold": true,
				"strips": [
					{
						"directory": "AmazingFeature_sticker/seq/sticker",
						"prefix": "sticker_",
						"digits": 1,
						"startIndex": 1,
						"frames": 6,
						"width": 500,
						"height": 500,
						"size": 4083,
						"sha256":
							"7ea5ea227e008b6624a5ff68c4d3323016be54c9854274da1f3cc9ed98f9ca1c",
					},
				],
			},
		],
		"scene": {
			"directory": "AmazingFeature_reshape2d",
			"size": 225191,
			"sha256":
				"c622020ebd5faa8085dd82b1c1cdb44a634a0bae4bf0d2951f81aafb247ccaa0",
		},
		"secondarySlider": "effects_adjust_background_animation",
		"secondaryDefault": 0.6,
		"sticker": {
			"segments": ["AmazingFeature_sticker", "main.scene"],
			"size": 3878,
			"sha256":
				"5e7cf4df69cede159de716b038b534bdee0ad2e7cb07f56e7525d24d1c5615c8",
		},
		"controller": {
			"segments": ["AmazingFeature_sticker", "lua", "SeekModeScript.lua"],
			"size": 1149,
			"sha256":
				"22430dddbd06efeece1c48aeedcc3bd127c510a9f5b3724c030400b822fd6a62",
		},
		"images": [
			{
				"segments": [
					"AmazingFeature_makeup2",
					"image",
					"fhkffllo_1704685095_fdch_1704943608.png",
				],
				"size": 50066,
				"sha256":
					"09b68cfcad33fa2bbddad2c519313a0885a4d52db0f76e515edafae8ea7ac396",
				"width": 900,
				"height": 460,
			},
			{
				"segments": [
					"AmazingFeature_makeup2",
					"image",
					"ayqcbcag_1704685089_zsog_1704943604.png",
				],
				"size": 113938,
				"sha256":
					"0c1ad4bd6cd3465d8ed5070e446cae8226281f7e69ff9efcbf78f21b44a01903",
				"width": 512,
				"height": 512,
			},
			{
				"segments": [
					"AmazingFeature_makeup2",
					"image",
					"daywhqom_1704685104_kivv_1704943606.png",
				],
				"size": 16254,
				"sha256":
					"6d4b0c02deffd2d42a2c5ce0ef8f7a554ba0f0d2f036a4ad5f99660adf173b4a",
				"width": 512,
				"height": 512,
			},
		],
	},
];
