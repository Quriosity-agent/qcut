export const AUDIO_PARTICLES = {
	"family": "portrait-effect",
	"kind": "audio-particles",
	"effectId": "7626290519424978186",
	"name": "音频粒子",
	"resourceId": "7626290519424978186",
	"packageHash": "49478f0aa530ad67d669d2c46ed30f71",
	"category": "39654",
	"vip": true,
	"defaultDurationMs": 3000,
	"requiresMatte": true,
	"slider": "effects_adjust_intensity",
	"defaultValue": 0.75,
	"secondarySlider": "effects_adjust_vertical_chromatic",
	"secondaryDefault": 0.5,
	"extraControls": [
		{
			"key": "effects_adjust_number",
			"defaultValue": 0.2,
		},
		{
			"key": "effects_adjust_size",
			"defaultValue": 0.55,
		},
		{
			"key": "effects_adjust_texture",
			"defaultValue": 0,
		},
		{
			"key": "effects_adjust_noise",
			"defaultValue": 0.2,
		},
		{
			"key": "effects_adjust_soft",
			"defaultValue": 0.7,
		},
		{
			"key": "effects_adjust_range",
			"defaultValue": 0.5,
		},
		{
			"key": "effects_adjust_rotate",
			"defaultValue": 0,
		},
		{
			"key": "effects_adjust_speed",
			"defaultValue": 0.33,
		},
		{
			"key": "effects_adjust_distortion",
			"defaultValue": 0.33,
		},
		{
			"key": "effects_adjust_blur",
			"defaultValue": 0.66,
		},
		{
			"key": "effects_adjust_filter",
			"defaultValue": 0.1,
		},
		{
			"key": "effects_adjust_color",
			"defaultValue": 0,
		},
		{
			"key": "effects_adjust_background_animation",
			"defaultValue": 0.75,
		},
		{
			"key": "effects_adjust_luminance",
			"defaultValue": 1,
		},
	],
	"script": {
		"segments": ["AmazingFeature", "lua", "LumiFamily", "SpectrumManager.lua"],
		"size": 36361,
		"sha256":
			"1c2f41a4d27aa2e5a9af60094a406387b75267096f1b94be61f628711b446685",
	},
	"images": [
		{
			"segments": ["AmazingFeature", "image", "customFade.png"],
			"size": 396,
			"sha256":
				"2b937406ecc3934f52c96bd43abf3a53d8641e0360a82407dda34c85c2f9961a",
			"width": 201,
			"height": 3,
		},
		{
			"segments": ["AmazingFeature", "image", "glow_circle1.png"],
			"size": 12318,
			"sha256":
				"95b54e6dd24f2b6368f7c1f3d3bc32b3bc4c9341f4e1e29a3f95b39450a2ad7d",
			"width": 256,
			"height": 256,
		},
		{
			"segments": ["AmazingFeature", "image", "glow_circle2.png"],
			"size": 15001,
			"sha256":
				"5ce9da28f49199f1465f790933bb2691573789f7b2ac7f0460a66c3720b7fd58",
			"width": 256,
			"height": 256,
		},
		{
			"segments": ["AmazingFeature", "image", "glow_circle3.png"],
			"size": 875,
			"sha256":
				"bcee30af27622c82996384defcfa8a439324f70ca01dd824d7a2332aa9526e83",
			"width": 256,
			"height": 256,
		},
		{
			"segments": ["AmazingFeature", "image", "glow_circle4.png"],
			"size": 6979,
			"sha256":
				"8fbab54cbd8c0bbe042bd3ea77aca42133c13fc5dada5b6d4c3756eada80f7b7",
			"width": 256,
			"height": 256,
		},
	],
	"shaders": [
		{
			"segments": [
				"AmazingFeature",
				"effects",
				"LumiVertParticle",
				"xshader",
				"shaderLib",
				"shaderGLES",
				"921649439b264339f84c295e7517a0d0.vert",
			],
			"size": 9838,
			"sha256":
				"f6baed8a0405e6ef146e431af53090a99fe4a455b0ee1510c87d6e7ad4274f1b",
		},
		{
			"segments": [
				"AmazingFeature",
				"effects",
				"LumiVertParticle",
				"xshader",
				"shaderLib",
				"shaderGLES",
				"921649439b264339f84c295e7517a0d0.frag",
			],
			"size": 783,
			"sha256":
				"cbb3f5f64289bf3136345eddd800d1e6fdb2d4ec18877d780195ed2cc8678dd4",
		},
		{
			"segments": [
				"AmazingFeature",
				"effects",
				"LumiDeepGlow",
				"xshader",
				"shaderLib",
				"shaderGLES",
				"13800300ce6536946b7fdd98853c3b1f.frag",
			],
			"size": 1888,
			"sha256":
				"ce49c6a4af4dbeaa757880fe8ba6cfb7c01ea0f635368a0d0eb86495d9986bd2",
		},
		{
			"segments": [
				"AmazingFeature",
				"effects",
				"LumiDeepGlow",
				"xshader",
				"shaderLib",
				"shaderGLES",
				"d630b467c9c76a1fc777289222aff54c.frag",
			],
			"size": 171,
			"sha256":
				"1e8215c1e197daa5b1dfbee6c8c3a258a927a98a038a8fe47ed8d7a26b6ebbd7",
		},
		{
			"segments": [
				"AmazingFeature",
				"effects",
				"LumiDeepGlow",
				"xshader",
				"shaderLib",
				"shaderGLES",
				"da15aed9393f7f1b6fb4709e5716d506.frag",
			],
			"size": 1997,
			"sha256":
				"0102bba6e521d23a43bfb2bd3bb5c974d01bf1e09fed5d0f880387ca4a136b50",
		},
		{
			"segments": [
				"AmazingFeature",
				"effects",
				"LumiDeepGlow",
				"xshader",
				"shaderLib",
				"shaderGLES",
				"bcd274e176189c4bcab99dcb2698eabb.frag",
			],
			"size": 2609,
			"sha256":
				"67c0e539ed99090d9a1250b7a58fbf0c92b6da927ad5ad6f629a415d8e22cfdb",
		},
		{
			"segments": [
				"AmazingFeature",
				"effects",
				"LumiDeepGlow",
				"xshader",
				"shaderLib",
				"shaderGLES",
				"7efa3cf07a534da7dd862d7c394d71af.frag",
			],
			"size": 3666,
			"sha256":
				"e6efe126d1e2da4ee02ca3da2aec2a7bd28aeebedc7f73ff2beb318cfb425d15",
		},
		{
			"segments": [
				"AmazingFeature",
				"effects",
				"LumiLayer",
				"xshader",
				"shaderLib",
				"shaderGLES",
				"311011f458f3dd960d75dc31e1ae2f74.frag",
			],
			"size": 5787,
			"sha256":
				"53966a7f21d49b306b6b9fbaa03ac81ba6575cac91de9edbddd761dafb1519b6",
		},
	],
} as const;
