import { source, picture } from "./face-look-profile.js";
import type { ExpressionStickerProfile } from "./face-expression-sticker.js";
export const PEARLS_STICKER: ExpressionStickerProfile = {
	"family": "face-prop",
	"kind": "face-expression-sticker",
	"layout": "pearls",
	"effectId": "7395460782609173795",
	"name": "掉小珍珠啦",
	"resourceId": "7132336135748981255",
	"packageHash": "e68975c8783884a379af71d8ebf809c7",
	"category": "31759",
	"vip": false,
	"defaultDurationMs": 3000,
	"requiresMatte": false,
	"slider": "",
	"defaultValue": 0,
	"scene": {
		"panelContour": true,
		"directory": "AmazingFeature_distortion",
		"size": 233768,
		"sha256":
			"5121904c089c8f337830976e6293fdf17417f41ff4ae8e69c42e9e04676ebc19",
		"secondProgram": 1,
	},
	"streams": [
		{
			"fps": 18,
			"strips": [
				{
					"directory": "AmazingFeature_sticker/seq/clipname1",
					"prefix": "clipname1_",
					"digits": 3,
					"startIndex": 0,
					"width": 155,
					"height": 159,
					"frames": 11,
					"size": 6098,
					"sha256":
						"f457d9f62cf00655f98c87c0829491b2bf796cc42aece7f74aa7432c96e6747c",
				},
			],
			"paletteAlpha": true,
		},
		{
			"fps": 18,
			"strips": [
				{
					"directory": "AmazingFeature_sticker/seq/clipname2",
					"prefix": "clipname2_",
					"digits": 3,
					"startIndex": 0,
					"width": 155,
					"height": 159,
					"frames": 11,
					"size": 6006,
					"sha256":
						"435f8c4a185f6d22aedb2aa2d1879bdb9e1942b52bd13e4ec314d60904ba4da1",
				},
			],
			"paletteAlpha": true,
		},
	],
	files: [
		source({
			"file":
				"AmazingFeature_filter_and_bytool/mesh/eyePartFaceU_V2_zkfs_1660041645.mesh",
			"size": 35241,
			"sha256":
				"2fefc4b323551f22fa4ea708ef6e9646c75ff516f00a8b2dd1c0aeab91bf2881",
		}),
		source({
			"file":
				"AmazingFeature_filter_and_bytool/mesh/maskV2FaceU_V2_lobt_1660041645.mesh",
			"size": 45481,
			"sha256":
				"3b00467408f65f0ba67581f638ddffd6dc16130bae2ef39f7148ca9925fe4296",
		}),
		source({
			"file":
				"AmazingFeature_filter_and_bytool/lua/EffectFaceMakeupSystemScript.lua",
			"size": 3297,
			"sha256":
				"3473695328e0ffae69dab8ae8b597c0b8cbdb550b938f4e261b9e1af9a74805c",
		}),
		source({
			"file": "AmazingFeature_sticker/main.scene",
			"size": 5388,
			"sha256":
				"d28e63e408a7b5f516bb7e2e948d9655d56c09fc944b3c9f21e1f959da0f2eb8",
		}),
		source({
			"file":
				"AmazingFeature_filter_and_bytool/mesh/pupilFaceU_V2_ivog_1660049445.mesh",
			"size": 14834,
			"sha256":
				"498ae9cb8342c6278f8c58e1fa7b40d7c690322eb3257f4d3592ab3476434d02",
		}),
		source({
			"file":
				"AmazingFeature_filter_and_bytool/mesh/pupilCutoffFaceU_V2_ymjn_1660049445.mesh",
			"size": 29484,
			"sha256":
				"040460052187d21916051908b2cf790872af9ab0311e3602c88374c35bb4ca3f",
		}),
		source({
			"file": "wave/material/noface.material",
			"size": 1120,
			"sha256":
				"0ea48f23844fc5191131cb906f883d830ba7adcd460867af7a6ec2292ba6dd04",
		}),
		source({
			"file":
				"wave/Library/ShaderData/51ca8941b84f2f9df8830b4f3bfcc9ba/shaderGLES/0cd52ceaf1802a35edaf2f537840c35e.frag",
			"size": 1103,
			"sha256":
				"0efc8262b81f1dbc2d6c11d3ab8e0b7e1da1e6ef74443e429d3abbb78a4d0faf",
		}),
		source({
			"file": "AmazingFeaturezhuizong/lua/RatioParamsControl.lua",
			"size": 5917,
			"sha256":
				"0fbffb04816635d8dcf1cf72b02719596aafe0f712f2911054776f7db28a1b81",
		}),
	],
	images: [
		picture({
			"file": "AmazingFeature_filter_and_bytool/image/filter.png",
			"size": 240499,
			"sha256":
				"b9d733a05c47862a1911946b110ea459eae6522779c4738c84c9332332f55668",
			"width": 512,
			"height": 512,
		}),
		picture({
			"file":
				"AmazingFeature_filter_and_bytool/image/blusher000_ejbs_1660050185.png",
			"size": 176041,
			"sha256":
				"16ab33e22871c99ad1f00bc6db717bbd712c013db3f702e12dc6a1832cd93eeb",
			"width": 512,
			"height": 512,
		}),
		picture({
			"file":
				"AmazingFeature_filter_and_bytool/image/facialfeatures000_byoc_1660049938.png",
			"size": 28990,
			"sha256":
				"0424493914a8a4b4599dc31ce95728fab974e1f9212c41cb3136d6b224804063",
			"width": 512,
			"height": 512,
		}),
		picture({
			"file":
				"AmazingFeature_filter_and_bytool/image/eye000_qvhp_1660050131.png",
			"size": 142813,
			"sha256":
				"7851552cbd94dbf023471e78b32f667abd0624de1e92e27888f2d7a9fe2a881c",
			"width": 800,
			"height": 800,
		}),
		picture({
			"file":
				"AmazingFeature_filter_and_bytool/image/eye000_visa_1660050018.png",
			"size": 208323,
			"sha256":
				"a57552b30079265932089485f41dc5ec3b8f08a34129192fa4e368cc3a6c4301",
			"width": 500,
			"height": 256,
		}),
		picture({
			"file":
				"AmazingFeature_filter_and_bytool/image/eye000_wpuk_1660050081.png",
			"size": 75578,
			"sha256":
				"6964f27b79bf69573fb2c53dfdb2be30df7277b25e0de4c1bc4fe4ddca95867b",
			"width": 900,
			"height": 460,
		}),
		picture({
			"file":
				"AmazingFeature_filter_and_bytool/image/lipsKeypointFaceUCloseMouth_V2_vpss_1660049772.png",
			"size": 20807,
			"sha256":
				"9f6999708bf2b24ea03a7a0da93b566c058c09d5f449c76f43c5cf64827ca88a",
			"width": 230,
			"height": 115,
		}),
		picture({
			"file":
				"AmazingFeature_filter_and_bytool/image/lipsKeypointFaceUOpenMouth_V2_smxh_1660049772.png",
			"size": 22093,
			"sha256":
				"5f83cbdd8cdd12dbda05ca296f91b71711bcfea9840c66067dc53edbc6f984ac",
			"width": 230,
			"height": 115,
		}),
		picture({
			"file":
				"AmazingFeature_filter_and_bytool/image/pupilBlend000000000_ylxb_1660049538.png",
			"size": 18016,
			"sha256":
				"cf59ae240b4612d4cd13286ca9c98aa11955afca6aa2a2719161ca2faa709b14",
			"width": 150,
			"height": 150,
		}),
		picture({
			"file":
				"AmazingFeature_filter_and_bytool/image/pupilCutoffFaceU_V2_gqmi_1660049445.png",
			"size": 13347,
			"sha256":
				"1d92065d246931a45962c3f3ab2d3faf531553cb657d273de8287dd4201f0545",
			"width": 450,
			"height": 230,
		}),
		picture({
			"file":
				"AmazingFeature_filter_and_bytool/image/pupilBlend000000002_dcpr_1660049538.png",
			"size": 111,
			"sha256":
				"f461edcec9ebd60bbd9c6580e0f352e5da768942072c7f91a8a695b603fdd666",
			"width": 150,
			"height": 150,
		}),
		picture({
			"file": "AmazingFeature/image/fusion_mask.png",
			"size": 56013,
			"sha256":
				"fa81b41504803879a19ef2458d622df2d5dfdd811267b94f0d67d02bdc8099c5",
			"width": 320,
			"height": 320,
		}),
	],
};
