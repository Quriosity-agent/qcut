import type { PanelProfile } from "./face-panel.js";
import type { ClipPin } from "./layer-video.js";
export const MULTICAM: PanelProfile & { clips: readonly ClipPin[] } = {
	"family": "face-prop",
	"kind": "face-panel",
	"effectId": "7487887227582811428",
	"name": "多机位",
	"resourceId": "7487887227582811428",
	"packageHash": "a6f8c2061b4830405320b04596534db6",
	"category": "38510",
	"vip": true,
	"defaultDurationMs": 3000,
	"requiresMatte": false,
	"slider": "effects_adjust_luminance",
	"defaultValue": 0.5,
	"secondarySlider": "effects_adjust_size",
	"secondaryDefault": 0.5,
	"extraControls": [
		{
			"key": "effects_adjust_range",
			"defaultValue": 0,
		},
		{
			"key": "effects_adjust_number",
			"defaultValue": 1,
		},
	],
	"layout": "multicam",
	"script": {
		"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
		"size": 41304,
		"sha256":
			"dcc6b965713eac0346845495b1929bd0d264300da189a84c10023ee277a53092",
	},
	"scripts": [
		{
			"segments": ["AmazingFeature", "xshader", "putImg.frag"],
			"size": 2408,
			"sha256":
				"7f672238357ba3b680a9f217da603bb8ef2d51721c027236e8f2d990d0a61f21",
		},
		{
			"segments": ["AmazingFeature", "xshader", "putImg.vert"],
			"size": 653,
			"sha256":
				"68440fddba2a288fe8e78117c573446a6fe47969a1b18fffd03311efee757f31",
		},
		{
			"segments": ["AmazingFeature", "xshader", "putSucai.frag"],
			"size": 525,
			"sha256":
				"d953aaf8846847e67cd39a894ca56b481c144844c2ed80351accc15ff4df918e",
		},
		{
			"segments": ["AmazingFeature", "xshader", "putSucai.vert"],
			"size": 653,
			"sha256":
				"483379d17fcfc847d80577041da41b16983bd425e161ce7863ad66c8e0c31d5f",
		},
		{
			"segments": ["AmazingFeature", "mp4", "phone2.mp4"],
			"size": 636071,
			"sha256":
				"a3b33976d7eae0aed083fc22e1942cf143de250163ef4a23f73d104f4a5ab3ec",
		},
		{
			"segments": ["AmazingFeature", "mp4", "phone5.mp4"],
			"size": 421891,
			"sha256":
				"58c155e486063f76990920fb3e78400a9de8737ff1c35c407e0f909cefef156c",
		},
	],
	"images": [
		{
			"segments": ["AmazingFeature", "image", "1.png"],
			"size": 4262,
			"sha256":
				"1c5e2cf73bb95678b2c3021e572fe2e56bfb04e1d3f5e0558e90492199610588",
			"width": 225,
			"height": 475,
		},
		{
			"segments": ["AmazingFeature", "image", "2.png"],
			"size": 16778,
			"sha256":
				"07d028ba2ca70fc093ab86185ae87670e721658333e4fd1e563a2ecc696af546",
			"width": 225,
			"height": 475,
		},
	],
	"shaders": [
		{
			"segments": ["AmazingFeature", "lua", "AEData.lua"],
			"size": 14798,
			"sha256":
				"5aa98c1b0e6e22da503a44945557ffb60ccc34bdd46058ea663b1d3387469f03",
		},
		{
			"segments": ["AmazingFeature", "lua", "rectangles.lua"],
			"size": 74689,
			"sha256":
				"665c2e3f71aee539acd0a68b2501aa9671252cd7eab7434545f4f2f42008c832",
		},
	],
	"streams": [
		{
			"fps": 30,
			"strips": [
				{
					"directory": "AmazingFeature/seq/phone1",
					"prefix": "phone1_",
					"digits": 5,
					"startIndex": 0,
					"frames": 90,
					"size": 1651920,
					"width": 480,
					"height": 480,
					"sha256":
						"530c18666abf57060489146611a6f7eeff0bcafe218996bd2d4d430d244d03ad",
				},
			],
		},
		{
			"fps": 30,
			"strips": [
				{
					"directory": "AmazingFeature/seq/phone3",
					"prefix": "phone3_",
					"digits": 5,
					"startIndex": 0,
					"frames": 60,
					"size": 1170611,
					"width": 545,
					"height": 480,
					"sha256":
						"4cf45498994b6bd350e328986fa83e6cdd11b12909d9bee14ac3ba3c34d6e296",
				},
			],
		},
		{
			"fps": 30,
			"strips": [
				{
					"directory": "AmazingFeature/seq/phone3PNG_2",
					"prefix": "phone3PNG_",
					"digits": 5,
					"startIndex": 0,
					"frames": 12,
					"size": 40095,
					"width": 374,
					"height": 480,
					"sha256":
						"37689ead7e99c27e9a2ee209432d12a7fd89c3749fa13a7cbc87ee87d1adb3c1",
				},
			],
		},
		{
			"fps": 30,
			"strips": [
				{
					"directory": "AmazingFeature/seq/phone3PNG_2",
					"prefix": "phone3PNG_",
					"digits": 5,
					"startIndex": 12,
					"frames": 78,
					"size": 979720,
					"width": 390,
					"height": 500,
					"sha256":
						"374e489affe6f8fccced50a5b538b3f9d813a372e0d50496b38d2bae88c534b0",
				},
			],
		},
		{
			"fps": 30,
			"strips": [
				{
					"directory": "AmazingFeature/seq/phone4",
					"prefix": "phone4_",
					"digits": 5,
					"startIndex": 0,
					"frames": 25,
					"size": 5775,
					"width": 761,
					"height": 960,
					"sha256":
						"57bfbfc161a883e8cad3b6ac2f2a12749c8265fe1a73caf5767e9c6cf7aa2846",
				},
			],
		},
		{
			"fps": 30,
			"strips": [
				{
					"directory": "AmazingFeature/seq/phone4",
					"prefix": "phone4_",
					"digits": 5,
					"startIndex": 25,
					"frames": 65,
					"size": 555956,
					"width": 396,
					"height": 500,
					"sha256":
						"4aad0a06d66541f2552572c4e8c10b304200a7679e9d7650f9b6a71d685b2f0a",
				},
			],
		},
	],
	"clips": [
		{
			"width": 1090,
			"height": 480,
			"frames": 90,
			"fps": 30,
			"packed": true,
			"file": "AmazingFeature/mp4/phone2.mp4",
			"size": 636071,
			"sha256":
				"a3b33976d7eae0aed083fc22e1942cf143de250163ef4a23f73d104f4a5ab3ec",
		},
		{
			"width": 640,
			"height": 480,
			"frames": 90,
			"fps": 30,
			"packed": true,
			"file": "AmazingFeature/mp4/phone5.mp4",
			"size": 421891,
			"sha256":
				"58c155e486063f76990920fb3e78400a9de8737ff1c35c407e0f909cefef156c",
		},
	],
};
