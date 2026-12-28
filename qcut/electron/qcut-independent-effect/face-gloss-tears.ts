import type { GlossProfile } from "./face-gloss.js";
export const TEARS_PROFILE: GlossProfile = {
	"family": "face-prop",
	"kind": "face-gloss",
	"layout": "tears",
	"effectId": "7399498359142173992",
	"name": "黑色眼泪",
	"resourceId": "7154231632604434981",
	"packageHash": "0343aabd4b0ef59cc829bd1732be0bbd",
	"category": "40042",
	"vip": true,
	"defaultDurationMs": 3000,
	"requiresMatte": false,
	"slider": "effects_adjust_intensity",
	"defaultValue": 0.8,
	"secondarySlider": "effects_adjust_filter",
	"secondaryDefault": 0.8,
	"mesh": {
		"segments": ["AmazingFeature2999", "mesh", "face3d.mesh"],
		"sha256":
			"af3b76f8fd3c2a89c767cec1b2e59207f8b0c215d13ddf67773573968e63a588",
		"size": 83589,
	},
	"eye": {
		"segments": [
			"AmazingFeature",
			"mesh",
			"eyePartFaceU_V2_txbr_1665754609.mesh",
		],
		"sha256":
			"30098d2c7c50c376e057822b957dacc164de2dfe7e27eda8267b4f94d8ca5338",
		"size": 35080,
	},
	"face": {
		"segments": [
			"AmazingFeature",
			"mesh",
			"maskV2FaceU_V2_bala_1665754609.mesh",
		],
		"sha256":
			"8abf380b8658f49e0cda95f769358fc8c165ccf020ac21c63072819d6a1de6fa",
		"size": 45320,
	},
	"material": {
		"segments": ["AmazingFeature2999", "material", "face3d.material"],
		"sha256":
			"54b1225c1f90a48c97d68b603dfc7979b8d5ecb51971d51d20593f7d7de87409",
		"size": 2153,
	},
	"script": {
		"segments": ["AmazingFeature2999", "lua", "FaceMakeup3DMask.lua"],
		"sha256":
			"05496361d28c2a1a4649090d8108b0d04f52d8b32a1bc4009440c7f4b3c78ce8",
		"size": 21895,
	},
	"makeup": {
		"segments": ["AmazingFeature", "lua", "EffectFaceMakeupSystemScript.lua"],
		"sha256":
			"3473695328e0ffae69dab8ae8b597c0b8cbdb550b938f4e261b9e1af9a74805c",
		"size": 3297,
	},
	"clock": {
		"segments": ["AmazingFeature2999", "lua", "SeekModeScript.lua"],
		"sha256":
			"04a9c242bf97bfe62a389f1bc5ccc6af9c9b4273e1a7786df51d6156561bcc56",
		"size": 6015,
	},
	"images": [
		{
			"segments": ["AmazingFeature_filter", "image", "filter.png"],
			"sha256":
				"72f6828d66b85ea0ee1636f2a27880d2ba59e6e2b1d1b06a26914b868cc6ebb0",
			"size": 176918,
			"width": 512,
			"height": 512,
		},
		{
			"segments": ["AmazingFeature", "image", "blusher_gdkc_1665568920.png"],
			"sha256":
				"e8fa410a82723967950e295b95f21ee4a981f05b8a0ef4c3acdfe5d1c9c7e257",
			"size": 57049,
			"width": 350,
			"height": 350,
		},
		{
			"segments": [
				"AmazingFeature",
				"image",
				"facialfeatures000_ggbd_1665652347.png",
			],
			"sha256":
				"35271dfb44ab89c996a8155445623db29b3ddb657235aa75d513bb4c562559f0",
			"size": 26463,
			"width": 350,
			"height": 350,
		},
		{
			"segments": ["AmazingFeature", "image", "eye_bvlq_1665751517.png"],
			"sha256":
				"70164d4749e1fe18d979398635107d363ccea97baaed1f286ae4fb424e242641",
			"size": 58474,
			"width": 500,
			"height": 256,
		},
		{
			"segments": ["AmazingFeature", "image", "eyelash_tpud_1665653801.png"],
			"sha256":
				"d8d3d0c20c82c455592e1eff82358044e4377974b015d03d24579316684228ff",
			"size": 20123,
			"width": 500,
			"height": 256,
		},
		{
			"segments": ["AmazingFeature", "image", "eyebrow000_zurq_1665495581.png"],
			"sha256":
				"84cdf9d1b27cd82ea07684f992e26fdf544d560cf0f267d4cd7973eb8eb25825",
			"size": 37307,
			"width": 500,
			"height": 256,
		},
		{
			"segments": ["AmazingFeature", "image", "lip001_tcka_1665495798.png"],
			"sha256":
				"c5474c85ec18a7905ae8a14fcbbb5b97c782b2146df475a5962c05c4d0991c47",
			"size": 81739,
			"width": 460,
			"height": 230,
		},
		{
			"segments": ["AmazingFeature", "image", "lip000_ruvq_1665495792.png"],
			"sha256":
				"a91b1c4b231cddccfcf942ba7536ad194f06637d26caa2bf04499f1be606dee4",
			"size": 84585,
			"width": 460,
			"height": 230,
		},
		{
			"segments": ["AmazingFeature", "image", "Empty_jhjt_1665754611.png"],
			"sha256":
				"e27bcd9f275c4416314f8b904173f9fde987f32675779e5e24a6c9182aeb0223",
			"size": 4732,
			"width": 1,
			"height": 1,
		},
		{
			"segments": ["AmazingFeature1", "image", "mask6.png"],
			"sha256":
				"080249f3dd15b6147a5704fcf70cbc62b58c56a29143eee01551538ad438a225",
			"size": 8642,
			"width": 400,
			"height": 400,
		},
		{
			"segments": [
				"AmazingFeature1",
				"image",
				"img_v2_82d20f91-80f8-4faa-84ff-c62ec6e8604g.png",
			],
			"sha256":
				"cef67259c57ecd4104ec9f12e9f47be0537aafeaea74363b9712fb7981e13800",
			"size": 6354,
			"width": 400,
			"height": 300,
		},
	],
	"env": {
		"segments": ["AmazingFeature2999", "image", "051516.png"],
		"sha256":
			"32df4831cbcd58cc4d957af5950d97540ac41a84a123a36da95c18c849c588ee",
		"size": 28515,
		"width": 512,
		"height": 256,
	},
	"layers": [],
	"streams": [
		{
			"fps": 30,
			"hold": true,
			"rgbaAlpha": true,
			"strips": [
				{
					"directory": "AmazingFeature2999/seq/Untitled_2",
					"prefix": "",
					"digits": 1,
					"startIndex": 1,
					"width": 500,
					"height": 500,
					"frames": 40,
					"size": 299460,
					"sha256":
						"f6f7b1425f7b49cef5d18afce6d102783e2a5f6729176df656c5c3287f06ae29",
				},
			],
		},
		{
			"fps": 30,
			"hold": true,
			"rgbaAlpha": true,
			"strips": [
				{
					"directory": "AmazingFeature2999/seq/Untitled_3",
					"prefix": "",
					"digits": 1,
					"startIndex": 1,
					"width": 500,
					"height": 500,
					"frames": 40,
					"size": 517444,
					"sha256":
						"ed009aa342ab34e15d5c3eb72aeec3eb8161b4a5b3c6cfb1189cf8c7a019c4bd",
				},
			],
		},
		{
			"fps": 30,
			"hold": true,
			"rgbaAlpha": true,
			"strips": [
				{
					"directory": "AmazingFeature2999/seq/Untitled_4",
					"prefix": "",
					"digits": 1,
					"startIndex": 1,
					"width": 500,
					"height": 500,
					"frames": 40,
					"size": 610917,
					"sha256":
						"963f06a7af735b7fd559c9717deefec8212b7a7155bb26b3517e519bf084b0ef",
				},
			],
		},
	],
	"coverage": {
		"segments": ["AmazingFeature1", "mesh", "face3d.mesh"],
		"size": 158965,
		"sha256":
			"b8f5ced0b198e31d5b3fc96a0d1b94f2a5421ae55fc2136fc87887ba2286b1ef",
	},
};
