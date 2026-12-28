import { source, picture } from "./face-look-profile.js";
import type { ExpressionStickerProfile } from "./face-expression-sticker.js";
export const CUTE_STICKER: ExpressionStickerProfile = {
	"family": "face-prop",
	"kind": "face-expression-sticker",
	"layout": "cute",
	"effectId": "7395461366594800930",
	"name": "我太可爱了",
	"resourceId": "7132773677086544398",
	"packageHash": "6195730b662a1d0fb2b6723059d90466",
	"category": "31759",
	"vip": true,
	"defaultDurationMs": 3000,
	"requiresMatte": false,
	"slider": "",
	"defaultValue": 0,
	"scene": {
		"panelContour": true,
		"directory": "AmazingFeature_distortion",
		"size": 36568,
		"sha256":
			"f829160716c88dd3c5c8124473ee963c38b8dce3342d0ce1741745f8ce19ee65",
	},
	"streams": [
		{
			"fps": 8,
			"strips": [
				{
					"directory": "AmazingFeature_scale_head_and_sticker/seq/clipname1",
					"prefix": "clipname1_",
					"digits": 3,
					"startIndex": 0,
					"width": 537,
					"height": 709,
					"frames": 7,
					"size": 85545,
					"sha256":
						"a878a53767fb491be2a67f6c5e5ccdb7497d26b060c71b72f9c86bc884d46c0a",
				},
			],
			"rgbaAlpha": true,
		},
		{
			"fps": 8,
			"strips": [
				{
					"directory": "AmazingFeature_pupil/seq/Untitled_5",
					"prefix": "",
					"digits": 1,
					"startIndex": 1,
					"width": 150,
					"height": 150,
					"frames": 3,
					"size": 21843,
					"sha256":
						"1e684f4a995ea27b63928856371d62e1abade7778bf000712ee0baf2233beadd",
				},
			],
			"rgbaAlpha": true,
		},
	],
	files: [
		source({
			"file": "AmazingFeature_bytool/mesh/eyePartFaceU_V2_jcvm_1660015690.mesh",
			"size": 35080,
			"sha256":
				"0a75b10e88f2ee71597d7535ebb34480a7eeec27b2fab33adc7d96697ab4a60c",
		}),
		source({
			"file": "AmazingFeature_bytool/mesh/maskV2FaceU_V2_onph_1660015190.mesh",
			"size": 45320,
			"sha256":
				"b3c4a07f2359676fcdd10f21c02f80f5d61cd72bf5f20368c279418855061943",
		}),
		source({
			"file": "AmazingFeature_bytool/lua/EffectFaceMakeupSystemScript.lua",
			"size": 3297,
			"sha256":
				"3473695328e0ffae69dab8ae8b597c0b8cbdb550b938f4e261b9e1af9a74805c",
		}),
		source({
			"file": "AmazingFeature_scale_head_and_sticker/main.scene",
			"size": 5254,
			"sha256":
				"2c4e46b3ddf319b95f31889cc51cfb4b89f6538914243666974c2b4e8cbe3f48",
		}),
		source({
			"file": "AmazingFeature/face3dMesh22_1651745422.mesh",
			"size": 138409,
			"sha256":
				"a6f50c8038db95ca361599e2832b5e69984e53de6064134350d068857763b594",
		}),
		source({
			"file": "AmazingFeature/mesh/face3dMesh22_1651745422.mesh",
			"size": 16914,
			"sha256":
				"ac587ee11c289841e87687450d5cb2806db8b86d1710f03d66e64f6154b8e814",
		}),
		source({
			"file": "AmazingFeature/lua/GraphSystem.lua",
			"size": 7274,
			"sha256":
				"dea286d25d12244a3b782e07b6b367566f4f0ad855a10c869e2da54b8d513f1e",
		}),
		source({
			"file": "AmazingFeature_pupil/lua/Eyeball3D.lua",
			"size": 12871,
			"sha256":
				"aaaf72382022dd91affcf10f578eeb18c73b1b9458f2fe22bc085c65c8b213f5",
		}),
		source({
			"file": "AmazingFeature_beauty_and_filter/xshader/smooth.frag",
			"size": 10310,
			"sha256":
				"c5410f00eedc6d554d9b7c8c67ab521c0b7f6e8eac73b82f7ccb4c6f74fa84a4",
		}),
	],
	images: [
		picture({
			"file": "AmazingFeature_beauty_and_filter/image/filter.png",
			"size": 209523,
			"sha256":
				"a075ce8a8e8b95e8ca83e174f8fe85724d1ea5d7973a1017bc31a0a140e800c9",
			"width": 512,
			"height": 512,
		}),
		picture({
			"file": "AmazingFeature_bytool/image/blusher000_ecft_1660015966.png",
			"size": 238263,
			"sha256":
				"d2f0c653aa9e2224d0ae87195b80e1a2b4f04655817bdeca85b4d61f5b7bc018",
			"width": 720,
			"height": 720,
		}),
		picture({
			"file":
				"AmazingFeature_bytool/image/facialfeatures000_tiax_1660015196.png",
			"size": 30454,
			"sha256":
				"aa6912e5f35ab45a5f500295ce7ad8cd2be27b16ff14009cedad6b8dbdb4d731",
			"width": 512,
			"height": 512,
		}),
		picture({
			"file": "AmazingFeature_bytool/image/eye000_byko_1660015777.png",
			"size": 17582,
			"sha256":
				"4ed70fea941e6e88615d1f8e280c7d759a08b2f90fef1e8b2d16d27e6aaf006e",
			"width": 512,
			"height": 262,
		}),
		picture({
			"file": "AmazingFeature_bytool/image/eye000_oytf_1660015850.png",
			"size": 16854,
			"sha256":
				"8e140e6b8257e5ebb492768544548235971cd66e8f3f4d9efe4a4a226a589d43",
			"width": 512,
			"height": 262,
		}),
		picture({
			"file": "AmazingFeature_bytool/image/eye000_ymdc_1660015708.png",
			"size": 19619,
			"sha256":
				"1dd656da938c6e2f4ff2157c57940f2e84e53f2b446d5b9e8a6a6ee55d42df65",
			"width": 512,
			"height": 262,
		}),
		picture({
			"file": "AmazingFeature_bytool/image/lips0001_zeko_1660015470.png",
			"size": 55289,
			"sha256":
				"a600739905f4e096c1e0c862ae8ee9ba93cdbf6b011d6f9be18d1c5d88512417",
			"width": 460,
			"height": 230,
		}),
		picture({
			"file": "AmazingFeature_bytool/image/lips0000_twqr_1660015470.png",
			"size": 93898,
			"sha256":
				"b0c68868cfb878f1bb7b84acb787418b11f0b02999b4e2eca4b7f631ba2f931b",
			"width": 459,
			"height": 230,
		}),
		picture({
			"file": "AmazingFeature_pupil/image/eyeMask.png",
			"size": 6104,
			"sha256":
				"468652287dd7a8a923b6a8e11145b5fc1b472f4afd4f3dd05136929bb7a2b15a",
			"width": 150,
			"height": 75,
		}),
		picture({
			"file": "AmazingFeature_bytool/image/blusher000_ovda_1660016086.png",
			"size": 28279,
			"sha256":
				"6d5a1e2a9d16f482f07c62211e13345d6df6ad603f1efc4b4288cf8b81039982",
			"width": 512,
			"height": 512,
		}),
	],
};
