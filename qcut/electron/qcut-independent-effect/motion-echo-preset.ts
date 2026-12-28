export const MOTION_ECHO = {
	"family": "portrait-effect",
	"kind": "motion-echo",
	"effectId": "7399496670997744930",
	"name": "抽帧拖影",
	"resourceId": "7353197719587918362",
	"packageHash": "59f0f963243b71d4d864caa0964dc941",
	"category": "5913750",
	"vip": true,
	"defaultDurationMs": 3000,
	"requiresMatte": false,
	"slider": "effects_adjust_blur",
	"defaultValue": 0.75,
	"secondarySlider": "effects_adjust_range",
	"secondaryDefault": 0.8,
	"extraControls": [
		{
			"key": "effects_adjust_speed",
			"defaultValue": 0.4,
		},
		{
			"key": "effects_adjust_filter",
			"defaultValue": 0.2,
		},
	],
	"script": {
		"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
		"size": 5699,
		"sha256":
			"467edec6de104416b02128503b3f27470eeffafe00f91d46339800f91aa4f3a2",
	},
	"images": [
		{
			"segments": ["AmazingFeature", "image", "filter_bg.png"],
			"size": 265368,
			"sha256":
				"d5222001a583600ff94a531f2a05413b77ea997d9e663fda1a955d5c03785379",
			"width": 512,
			"height": 512,
		},
	],
	"shaders": [
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"c8b6bd9cdbe86140503892732cf14299",
				"shaderGLES",
				"509c14f733050a8cc4c64168104b004d.frag",
			],
			"size": 5242,
			"sha256":
				"566284406d158274e987af5b80b55a9fbb03b5051d3e0c861211198b0abf3f13",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"f43ad995843c8b27a13731a66265ecc0",
				"shaderGLES",
				"505589cc4b50ad59f59e974bef0e4a07.frag",
			],
			"size": 326,
			"sha256":
				"981efd629e7312366782da9f24a7e160b733450bbcb7585b5d0863c49893ae7a",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"2837212ad20338984e8abf7334dd1eaf",
				"shaderGLES",
				"1c5ded5ed9da54e96da887507296aec1.frag",
			],
			"size": 9074,
			"sha256":
				"2bf0be198c0092b5ea1ca4b4c1b824e6ac27a9d4131782f3590ed6477cedcdcd",
		},
	],
} as const;
