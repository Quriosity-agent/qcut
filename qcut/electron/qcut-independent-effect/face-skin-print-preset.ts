import type { SkinPrintProfile } from "./face-skin-print.js";
export const SKIN_PRINT: SkinPrintProfile = {
	"family": "face-prop",
	"kind": "face-skin-print",
	"effectId": "7395461134054198580",
	"resourceId": "7197741530751177274",
	"name": "吻痕坏笑",
	"packageHash": "472108d3f8b349b515d7ec17c1a2d305",
	"category": "31759",
	"vip": false,
	"defaultDurationMs": 3000,
	"requiresMatte": false,
	"slider": "effects_adjust_texture",
	"defaultValue": 1,
	"streams": [],
	"scene": {
		"directory": "AmazingFeature_distortion",
		"size": 237349,
		"sha256":
			"e66ffe32b3cce1cf710cc0df6cc473d8dc93fd6f9ef4300735d38f1d93879d61",
	},
	"mesh": {
		"segments": ["AmazingFeature_on_face", "mesh", "Mesh1200wan.mesh"],
		"size": 83630,
		"sha256":
			"0b6cd5dd9d71ae18447f64d50be1535db9b96442a6e7880cec685dfece45de56",
	},
	"mask": {
		"segments": [
			"AmazingFeature_on_shoulder",
			"mesh",
			"mask_faceuv22994_mesh.mesh",
		],
		"size": 45481,
		"sha256":
			"27450ea949da73272daf38e24b2f1541249eef8514e116085d0ddd87000318ec",
	},
	"shoulder": {
		"segments": ["AmazingFeature_on_shoulder", "main.scene"],
		"size": 10758,
		"sha256":
			"90eecffdc8641c62c2819a195e63505763fce5a796143c108a5f2928c66927f1",
	},
	"scripts": [
		{
			"segments": ["AmazingFeature_on_face", "lua", "Face3DSystem.lua"],
			"size": 3322,
			"sha256":
				"92a750ff350cc99bf7eb5187a58347fd6d3e54c8ff00fbf61768a3463c51b4a6",
		},
		{
			"segments": ["AmazingFeature_on_shoulder", "lua", "SeekModeScript.lua"],
			"size": 1375,
			"sha256":
				"1f10c8d5f4feb96d2152634a764b39f6cb28af97057148e3867de0ecd4e8cdab",
		},
		{
			"segments": ["AmazingFeature_distortion", "lua", "SeekModeScript.lua"],
			"size": 2615,
			"sha256":
				"9ac62ce596138b104271bd4136e5efee08ab2dcad9e36aa19c1efad547770649",
		},
	],
	"images": [
		{
			"segments": ["AmazingFeature_on_face", "image", "makeup3d_open.png"],
			"size": 388257,
			"sha256":
				"9de531daa4d5d1ad0c204c95d27b5227566107ec9bfe49b630d335c83346c018",
			"width": 512,
			"height": 512,
		},
		{
			"segments": ["AmazingFeature_on_shoulder", "image", "169.png"],
			"size": 108536,
			"sha256":
				"f6a0d8b8282d7053e27be9eada125112723d779edc55e5e0d6584d696d329e87",
			"width": 720,
			"height": 720,
		},
		{
			"segments": ["AmazingFeature_on_shoulder", "image", "mask.png"],
			"size": 45228,
			"sha256":
				"6c0302673e70262ba2bb24fa70fb580c1e442b1f2f5a131a7fa2eda96cdf1176",
			"width": 512,
			"height": 512,
		},
	],
};
