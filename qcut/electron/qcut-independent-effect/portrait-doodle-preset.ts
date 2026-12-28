export const DOODLE = {
	"family": "portrait-effect",
	"kind": "portrait-doodle",
	"effectId": "7399495041212779816",
	"name": "可爱涂鸦",
	"resourceId": "7267137261697765943",
	"packageHash": "3b8f6203dfedcd2ff5d17ff6ac6bef78",
	"category": "5913750",
	"vip": true,
	"defaultDurationMs": 8000,
	"requiresMatte": true,
	"slider": "sticker",
	"defaultValue": 0.4,
	"secondarySlider": "effects_adjust_number",
	"secondaryDefault": 0.5,
	"extraControls": [
		{
			"key": "effects_adjust_filter",
			"defaultValue": 0.5,
		},
		{
			"key": "effects_adjust_range",
			"defaultValue": 0.18,
		},
		{
			"key": "effects_adjust_speed",
			"defaultValue": 0.3,
		},
	],
	"script": {
		"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
		"size": 61683,
		"sha256":
			"cced33d3ebbf8dc698dbcc23b44b01e570d3247b2eb1caf7a5b14a263e372ff8",
	},
	"images": [
		{
			"segments": ["AmazingFeature", "others", "filter.png"],
			"size": 231237,
			"sha256":
				"177eaa82dac01e4507911ade9e4b3dfd00e4e1ac920057921bba2e63bd105014",
			"width": 512,
			"height": 512,
		},
		{
			"segments": ["AmazingFeature", "image_test", "shape.png"],
			"size": 149211,
			"sha256":
				"69bdc6ad817e546be17dd9d3e20a1f89e8840338af28e69079b1c640421dd0d2",
			"width": 512,
			"height": 512,
		},
		{
			"segments": ["AmazingFeature", "image_test", "grain.png"],
			"size": 47077,
			"sha256":
				"2791512f9639598e1e068517022193ed60e9e5ba3a8bb708857300ba41ab23f5",
			"width": 512,
			"height": 512,
		},
	],
	"shaders": [
		{
			"segments": ["AmazingFeature", "xshader", "contourLine.vert"],
			"size": 2799,
			"sha256":
				"e6f6005d770796c750f7ff48ab3d17b856dfe0d048e7df22daf37c7896b67174",
		},
		{
			"segments": ["AmazingFeature", "xshader", "contourLine.frag"],
			"size": 3589,
			"sha256":
				"81312501ff9c303200403f76d0c43ee9e4220c21c74dbed9358566fdfb906a36",
		},
		{
			"segments": ["AmazingFeature", "xshader", "bigSticker.frag"],
			"size": 7743,
			"sha256":
				"2656c62c50d71c0174f32f3600adbc3d87a7886bd2d109f21466bbbd852276e5",
		},
		{
			"segments": ["AmazingFeature", "xshader", "blending.frag"],
			"size": 3775,
			"sha256":
				"3c56b4b2d85fb0b24c1862c45493753665282ec741539601f43354f5f642912f",
		},
	],
} as const;
