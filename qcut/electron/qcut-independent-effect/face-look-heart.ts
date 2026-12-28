import { source, picture, type LookProfile } from "./face-look-profile.js";
export const HEART_LOOK: LookProfile = {
	"family": "face-prop",
	"kind": "face-look",
	"layout": "heart",
	"effectId": "7395461093000334627",
	"name": "爱心美瞳",
	"resourceId": "7194734371872444965",
	"packageHash": "a33935222526809c09e645f5f44b7a69",
	"category": "38389",
	"vip": true,
	"defaultDurationMs": 3000,
	"requiresMatte": false,
	"slider": "effects_adjust_intensity",
	"defaultValue": 0.7,
	"secondarySlider": "effects_adjust_range",
	"secondaryDefault": 0.5,
	"extraControls": [
		{
			"key": "effects_adjust_filter",
			"defaultValue": 0.5,
		},
	],
	"streams": [
		{
			"fps": 16,
			"strips": [
				{
					"directory": "AmazingFeature_pupil/seq/axmt",
					"prefix": "axmt_",
					"digits": 3,
					"startIndex": 0,
					"width": 200,
					"height": 200,
					"frames": 30,
					"size": 944795,
					"sha256":
						"912dc3044affe83afe5575f8bee539df2321a8d123da7014c186d54540270d83",
				},
			],
		},
	],
	files: [
		source({
			"file": "AmazingFeature_makeup/mesh/eyePartFaceU_vkdu_1675237766.mesh",
			"size": 35241,
			"sha256":
				"bce5b8e7f5dd7374f0bce9012f3bee15f911cb3d26e5ea8a4adeac177131d869",
		}),
		source({
			"file": "AmazingFeature_makeup/mesh/maskV2FaceU_nnxn_1675237766.mesh",
			"size": 45481,
			"sha256":
				"85d8f5f3e6206b66151db50998e032056f50e70c89b2c7060a409b94330f9254",
		}),
		source({
			"file": "AmazingFeature_makeup/lua/EffectFaceMakeupSystemScript.lua",
			"size": 3554,
			"sha256":
				"d76cbd38a880f660775c3e2b2d4fcbfcd313d84189b2433cdb41bfef41b0538c",
		}),
		source({
			"file": "AmazingFeature_pupil/lua/SeekModeScript.lua",
			"size": 5855,
			"sha256":
				"6d8a064fa088a98205832753b3ad7aebb87b3967bb44fcdd2f72466426c339de",
		}),
		source({
			"file": "AmazingFeature_pupil2/lua/SeekModeScript.lua",
			"size": 5636,
			"sha256":
				"dba8a6c955828d668986281a6ec739c4b9af1684a2a5633de4d3a8a835537cb0",
		}),
	],
	images: [
		picture({
			"file":
				"AmazingFeature_filter_eye/image/humrxeuz_1625597260humrxeuz_1625597260ymyp.png",
			"size": 99705,
			"sha256":
				"7680c3a54ff2b3426d3e5eb53f68e2838b55a4f53d6996c8778e7ba2310f5d77",
			"width": 512,
			"height": 512,
		}),
		picture({
			"file":
				"AmazingFeature_makeup/image/blusher000_dyek_1622197274blusher000_dyek_1622197274wopd.png",
			"size": 108606,
			"sha256":
				"f4e8e5d5b7c5661acb6deea74df43970a89c4fafe87e380d45449b126e42043c",
			"width": 512,
			"height": 512,
		}),
		picture({
			"file":
				"AmazingFeature_makeup/image/facialfeatures000_vrke_1622197413facialfeatures000_vrke_1622197413wopd.png",
			"size": 76383,
			"sha256":
				"c2a341967115a26ed797752f9894aad217c02b938d9a4dbfc2171e27c5dd5acd",
			"width": 512,
			"height": 512,
		}),
		picture({
			"file":
				"AmazingFeature_makeup/image/eye000_zjuh_1622197330eye000_zjuh_1622197330wopd.png",
			"size": 71693,
			"sha256":
				"a97090ae5680fa6d8d370d2dfab6d42ecad5cab81fa3b783890c694fccebf5d1",
			"width": 400,
			"height": 200,
		}),
		picture({
			"file":
				"AmazingFeature_makeup/image/eye000_kacu_1622197350eye000_kacu_1622197350wopd.png",
			"size": 16872,
			"sha256":
				"75db091d52b1d689adbe58fc77ede52cfe0ca4bf610364794a59437672724113",
			"width": 400,
			"height": 200,
		}),
		picture({
			"file":
				"AmazingFeature_makeup/image/lips0001_rzxb_1622197440lips0001_rzxb_1622197440wopd.png",
			"size": 28151,
			"sha256":
				"c90eef83aeb8592cdd3c503420798488c7f627218c1fe940707e759bfaaa9d07",
			"width": 250,
			"height": 125,
		}),
		picture({
			"file":
				"AmazingFeature_makeup/image/lips0000_gipo_1622197440lips0000_gipo_1622197440wopd.png",
			"size": 30318,
			"sha256":
				"eb0309ea0bccd85bfde78bad0bab014b3901629d83fe58ecac7c287b09dca012",
			"width": 250,
			"height": 125,
		}),
		picture({
			"file": "AmazingFeature_pupil2/image/axmt_000.png",
			"size": 10837,
			"sha256":
				"03dd9e0f943f5cb032714a99d193b75c17b4f0994d32cf4ab0ab872b8d2901a8",
			"width": 200,
			"height": 200,
		}),
		picture({
			"file": "AmazingFeature_pupil/image/mask.png",
			"size": 27541,
			"sha256":
				"4ae46c2333df8e1794b63effa8ebff3d932bfd619cb91b6ecba096205e39c214",
			"width": 903,
			"height": 463,
		}),
		picture({
			"file": "AmazingFeature_filter_eye/image/rfgubzir_1675148614.png",
			"size": 2408,
			"sha256":
				"1f857b7df6f49e38200e6bc386f14e04b224ca42eda834482e63d2533e59e02d",
			"width": 500,
			"height": 256,
		}),
		picture({
			"file":
				"AmazingFeature_makeup/image/eye000_osmx_1622197319eye000_osmx_1622197319wopd.png",
			"size": 4522,
			"sha256":
				"65f7ac5efe5b292f4a918ad5c9eeccaa7cd13a30605a25b9af4e1300fcf14dfa",
			"width": 400,
			"height": 200,
		}),
		picture({
			"file":
				"AmazingFeature_makeup/image/blusher000_cqfl_1622197483blusher000_cqfl_1622197483wopd.png",
			"size": 21546,
			"sha256":
				"80ea3bb72eb8341062d68e54158158d6c43a6f43f202feaa5adf63cede1d2506",
			"width": 512,
			"height": 512,
		}),
	],
};
