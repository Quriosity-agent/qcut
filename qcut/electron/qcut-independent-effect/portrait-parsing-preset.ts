export const COLOR_CYCLE = {
	"family": "portrait-effect",
	"kind": "portrait-parsing",
	"effectId": "7399495435955522856",
	"resourceId": "6933131104274616840",
	"name": "炫彩 II",
	"packageHash": "af4d59b9a2009426f9d2bc8c2dab19df",
	"category": "5913750",
	"vip": false,
	"defaultDurationMs": 3000,
	"requiresMatte": false,
	"slider": "effects_adjust_speed",
	"defaultValue": 0.33,
	"secondarySlider": "effects_adjust_intensity",
	"secondaryDefault": 0.5,
	"script": {
		"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
		"size": 11072,
		"sha256":
			"c55eb30e1501adc565864bb914172913a9ca02bfdbeb4a8fb37fd793e9d18d36",
	},
	"shaders": [
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"e24a464350ce3731b5ff97340a13d9ad",
				"shaderGLES",
				"5e97e50d34277bca5269c61d96893d84.frag",
			],
			"size": 13433,
			"sha256":
				"7264de91d7c5e772f99634f2949753688a7180fce8d11c014c437cc238240fb4",
		},
	],
	"images": [
		{
			"segments": ["AmazingFeature", "image", "color cycle.png"],
			"size": 1010,
			"sha256":
				"d2482cb45c0dd9ba59654c8a33c09a78ff61d922781c9c1b21d73af8ecf8842e",
			"width": 1024,
			"height": 1,
		},
	],
} as const;
