import type { PanelProfile } from "./face-panel.js";
export const FOCUS_PLATE: PanelProfile = {
	"family": "face-prop",
	"kind": "face-panel",
	"effectId": "7576927346695982361",
	"name": "人物聚焦",
	"resourceId": "7576927346695982361",
	"packageHash": "2971968f3182c1443016f79f83a9a043",
	"category": "34205",
	"vip": true,
	"defaultDurationMs": 3000,
	"requiresMatte": false,
	"slider": "effects_adjust_size",
	"defaultValue": 0.5,
	"secondarySlider": "effects_adjust_horizontal_shift",
	"secondaryDefault": 0.6,
	"extraControls": [
		{
			"key": "effects_adjust_vertical_shift",
			"defaultValue": 0.6,
		},
		{
			"key": "effects_adjust_intensity",
			"defaultValue": 1,
		},
		{
			"key": "effects_adjust_background_animation",
			"defaultValue": 0.2,
		},
	],
	"layout": "focus-plate",
	"script": {
		"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiExportData.lua"],
		"size": 9784,
		"sha256":
			"9f0afbb257d02cee5b734059db75fea670b9af1248375f826ced5c2bc614f017",
	},
	"scripts": [
		{
			"segments": [
				"AmazingFeature",
				"effects",
				"LumiAnimSeqFace",
				"lua",
				"LumiAnimSeqFace.lua",
			],
			"size": 13669,
			"sha256":
				"5768571ce69b72d636c7b8492ef86c7a9bca75f59d94bde4d388b6fc61575859",
		},
	],
	"images": [
		{
			"segments": ["AmazingFeature", "resource", "images", "cir.png"],
			"size": 29706,
			"sha256":
				"48fa0da6e9ec8aa187fbe3340ec2f00ba82a75200124e5f9ff0d53e05ade38f5",
			"width": 512,
			"height": 512,
		},
	],
	"shaders": [
		{
			"segments": [
				"AmazingFeature",
				"effects",
				"LumiAnimSeqLoadAndCrop",
				"xshader",
				"shaderLib",
				"shaderGLES",
				"eade43c2f1bac03288c074b3071433fe.frag",
			],
			"size": 3669,
			"sha256":
				"cad2966ff735e42a7a8216d079ed833dd1f40764b1a19f39e2a711f038209109",
		},
		{
			"segments": [
				"AmazingFeature",
				"effects",
				"LumiAnimSeqFace",
				"xshader",
				"shaderLib",
				"shaderGLES",
				"4371507749847ace4183f20c6f20ffe9.vert",
			],
			"size": 1387,
			"sha256":
				"837d9d70175dc2fb8f30aa7bd19f39c4c263059031a588ca2d13f3ac23e14158",
		},
		{
			"segments": [
				"AmazingFeature",
				"effects",
				"LumiAnimSeqFace",
				"xshader",
				"shaderLib",
				"shaderGLES",
				"4371507749847ace4183f20c6f20ffe9.frag",
			],
			"size": 592,
			"sha256":
				"89d08d5d0ef2bad8eff2415a40379d28988a103d9bbece582eb5b9448cee269e",
		},
	],
	"streams": [],
};
