export const LIGHT_SCAN = {
	"family": "portrait-effect",
	"kind": "portrait-light-scan",
	"effectId": "7399494846475472168",
	"resourceId": "7254547939194835515",
	"name": "光线拖影",
	"packageHash": "1cee833d647541e86d24bb2f7b7635ea",
	"category": "5913750",
	"vip": true,
	"defaultDurationMs": 3000,
	"requiresMatte": false,
	"slider": "effects_adjust_luminance",
	"defaultValue": 0.699999988079071,
	"secondarySlider": "effects_adjust_blur",
	"secondaryDefault": 0.3,
	"extraControls": [
		{
			"key": "effects_adjust_speed",
			"defaultValue": 0.3330000042915344,
		},
		{
			"key": "effects_adjust_color",
			"defaultValue": 0.34,
		},
	],
	"script": {
		"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
		"size": 14663,
		"sha256":
			"c1dff4045c136e3dd536f72f7e8bef49125057024f78d28a7205487ff391a504",
	},
	"shaders": [
		{
			"segments": ["AmazingFeature", "xshader", "depthLayer.frag"],
			"size": 6754,
			"sha256":
				"3d92b3423c3d2245680adc9050b00ef21f7a5b36fe1951a7aa85c7a02e74699e",
		},
		{
			"segments": ["AmazingFeature", "xshader", "gaussian1.frag"],
			"size": 5837,
			"sha256":
				"5a4e6608a1b024eb957d577a88f6c7d068e8ad584ee8749d58937abed46b1cac",
		},
		{
			"segments": ["AmazingFeature", "xshader", "gaussian2.frag"],
			"size": 5092,
			"sha256":
				"79e0363bb58a4615f06601a4b13eae8730480f852d3a0147460d397e342fe75e",
		},
		{
			"segments": ["AmazingFeature", "xshader", "depthLayer0.frag"],
			"size": 846,
			"sha256":
				"e05d91672b50e74a7cd64253fe0b7c83307c6058b7fa60fe61202c28fa5b95b9",
		},
		{
			"segments": ["AmazingFeature", "xshader", "blending.frag"],
			"size": 4412,
			"sha256":
				"46b9f5b207068aecf8fd37f894fe0c72a09f85c322620ae6b25331c762be3618",
		},
	],
	"images": [
		{
			"segments": ["AmazingFeature", "image", "col1.png"],
			"size": 263,
			"sha256":
				"fa39f14d9bebb2f9799f0e7dfa6457cc56f68190bf804061498e636cc1c42251",
			"width": 180,
			"height": 1,
		},
		{
			"segments": ["AmazingFeature", "image", "col2.png"],
			"size": 235,
			"sha256":
				"9795a976b3436ffb1d8ace932a1eb5b08e1559d3fd2b3686161656be554faa1e",
			"width": 180,
			"height": 1,
		},
		{
			"segments": ["AmazingFeature", "image", "col3.png"],
			"size": 209,
			"sha256":
				"ce03817d5d00c9417af21e43c752361cdf7e9aaf13ae8041857a28373fd381c0",
			"width": 180,
			"height": 1,
		},
	],
} as const;
