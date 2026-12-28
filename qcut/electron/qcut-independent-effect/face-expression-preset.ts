import type { ExpressionProfile } from "./face-expression.js";
export const HEART_EYES: ExpressionProfile = {
	"family": "face-prop",
	"kind": "face-expression",
	"effectId": "7395461653623557376",
	"resourceId": "7182098630935843385",
	"name": "我爱了",
	"packageHash": "c3b7fe36ef2d34657cd1fdb4e1ddbd14",
	"category": "31759",
	"vip": true,
	"defaultDurationMs": 3000,
	"requiresMatte": false,
	"slider": "",
	"defaultValue": 0,
	"layout": "hearts",
	"streams": [],
	"mesh": {
		"segments": ["AmazingFeature", "face3dMesh29_1658824080.mesh"],
		"size": 159126,
		"sha256":
			"bc8d4f1a932922fa86ef84827e18e3319ece4ecfc0dd6a13456e4df93468f559",
	},
	"shape": {
		"segments": ["AmazingFeature", "mesh", "face3dMesh29_1658824080.mesh"],
		"size": 32150,
		"sha256":
			"8fd5406bf825ac404123d424b9765c714cd63974644be985fb5394d1c3f0cdac",
	},
	"controller": {
		"segments": ["AmazingFeature", "lua", "GraphSystem.lua"],
		"size": 7342,
		"sha256":
			"21d91964993f95e1fffd0db51c1032030d5e9f55a610c8c047632b49a1117853",
	},
	"pupil": {
		"segments": ["heart_makeup", "mesh", "pupilFaceU_tequ_1665726001.mesh"],
		"size": 14834,
		"sha256":
			"c05df66c353730faf23ee0b536c7c1c7648722be4f463424c2a413749b36b532",
	},
	"cutoff": {
		"segments": [
			"heart_makeup",
			"mesh",
			"pupilCutoffFaceU_mwox_1665726001.mesh",
		],
		"size": 29484,
		"sha256":
			"1d63c87728e8d5299f0879031b31ba4a625e0361517ee1072892a73da42e15d6",
	},
	"images": [
		{
			"segments": ["heart_makeup", "image", "heart.png"],
			"size": 9271,
			"sha256":
				"bd4cb07821032a4d437c4aa4c0e2621eaed04f46eb077267c67967d0d9841852",
			"width": 95,
			"height": 93,
		},
		{
			"segments": [
				"heart_makeup",
				"image",
				"pupilCutoffFaceU_V2_rrsj_1665726001.png",
			],
			"size": 13347,
			"sha256":
				"1d92065d246931a45962c3f3ab2d3faf531553cb657d273de8287dd4201f0545",
			"width": 450,
			"height": 230,
		},
	],
};
