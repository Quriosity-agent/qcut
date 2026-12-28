import type { PanelProfile } from "./face-panel.js";
export const CAMERA_ZOOM: PanelProfile = {
	"family": "face-prop",
	"kind": "face-panel",
	"effectId": "7405160545000672512",
	"name": "原相机拉近",
	"resourceId": "7400658188275552804",
	"packageHash": "c0dd18155ecedd34b2d8ece979f1d144",
	"category": "7728",
	"vip": true,
	"defaultDurationMs": 3000,
	"requiresMatte": false,
	"slider": "effects_adjust_speed",
	"defaultValue": 0.3181818181818181,
	"secondarySlider": "effects_adjust_intensity",
	"secondaryDefault": 0.5,
	"extraControls": [
		{
			"key": "effects_adjust_size",
			"defaultValue": 0.78,
		},
		{
			"key": "effects_adjust_horizontal_shift",
			"defaultValue": 0.5,
		},
		{
			"key": "effects_adjust_vertical_shift",
			"defaultValue": 0.5,
		},
	],
	"layout": "camera-zoom",
	"script": {
		"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiExportData.lua"],
		"size": 33832,
		"sha256":
			"34d4bb5217c928e50c35186bb6c0fdd970b8cc807e1a23a615f57cc1feff25e3",
	},
	"scripts": [
		{
			"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiManager.lua"],
			"size": 34724,
			"sha256":
				"2b9430a425363432d94b65606acf22fe8d32e4d99159026e935ea97ad511f747",
		},
	],
	"images": [
		{
			"segments": ["AmazingFeature", "resource", "images", "round.png"],
			"size": 70101,
			"sha256":
				"daf6e158c654be176aa08ec611af571bf33a565ab29db4739170afb4c5995e01",
			"width": 720,
			"height": 720,
		},
		{
			"segments": ["AmazingFeature", "resource", "images", "IMG_1246.png"],
			"size": 22415,
			"sha256":
				"e940019a59ae82ce84b49de6bb84155bb0329ccd3f7530d4f16cbe5ff9beb5a7",
			"width": 286,
			"height": 433,
		},
		{
			"segments": ["AmazingFeature", "resource", "images", "IMG_12461.png"],
			"size": 12995,
			"sha256":
				"0f19ab3b1e20af1ead389f390c91047ff0932015b56081b76e033326703bc2e9",
			"width": 196,
			"height": 216,
		},
		{
			"segments": ["AmazingFeature", "resource", "images", "1.png"],
			"size": 10149,
			"sha256":
				"754a23d498b6d77f58382740d8e785513784ed08188ee2c7e7a1b95344952858",
			"width": 107,
			"height": 148,
		},
	],
	"shaders": [],
	"streams": [],
};
