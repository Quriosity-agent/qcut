import type { PanelProfile } from "./face-panel.js";
export const TORN_PAPER: PanelProfile = {
	"family": "face-prop",
	"kind": "face-panel",
	"effectId": "7399496076962712866",
	"name": "撕纸特写",
	"resourceId": "7235886675845452349",
	"packageHash": "78fa5d52850bd30198900c0a6c643db2",
	"category": "5913750",
	"vip": true,
	"defaultDurationMs": 3000,
	"requiresMatte": false,
	"slider": "effects_adjust_speed",
	"defaultValue": 0.35,
	"secondarySlider": "effects_adjust_filter",
	"secondaryDefault": 1,
	"extraControls": [
		{
			"key": "effects_adjust_texture",
			"defaultValue": 1,
		},
	],
	"layout": "paper",
	"script": {
		"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
		"size": 20955,
		"sha256":
			"c9b11ab38dbfbcf3b42dc11b41df3a41e5d09bc7b5c257d137f2012056392aa9",
	},
	"scripts": [
		{
			"segments": ["AmazingFeature_cross", "lua", "SeekModeScript.lua"],
			"size": 1947,
			"sha256":
				"aaeb484d734627b2c9e90059a4a1ca722b70bd7fff9060d2940d06e4e2d783da",
		},
		{
			"segments": ["AmazingFeature_filter", "lua", "SeekModeScript.lua"],
			"size": 6773,
			"sha256":
				"4b08545080bbc24dff1634661cba636f51055ec2c13c5ac47f7f9bedb8d7dbdd",
		},
	],
	"images": [
		{
			"segments": ["AmazingFeature", "image", "bg.png"],
			"size": 602934,
			"sha256":
				"d77aa7cc9f19fb73679380883e622b2154478a467d82696b8697e67d26791a52",
			"width": 800,
			"height": 800,
		},
		{
			"segments": ["AmazingFeature", "image", "fg1.png"],
			"size": 428277,
			"sha256":
				"6a08b5db7531f1658a313c0b1c0752c6a550d3c6cb82d52925521ea195f1ee8e",
			"width": 800,
			"height": 800,
		},
		{
			"segments": ["AmazingFeature", "image", "fg2.png"],
			"size": 289550,
			"sha256":
				"b32f67f3e50856a41a90fafdaedaf320329c24a294fbd10b2797b0be8f96b318",
			"width": 800,
			"height": 800,
		},
	],
	"shaders": [
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"719c348ec6e7f5e7c389490beb28d1dc",
				"shaderGLES",
				"8cd86e841d100ac49d59bdcf310ebd9b.frag",
			],
			"size": 6976,
			"sha256":
				"617fd7554c82bae0e66c1252dfaed5a57d23e235513daeeb178df0d4c51cb891",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"cf6fb4ad32375d1c80f2dba7dad88b06",
				"shaderGLES",
				"b547d5eda1aaf67ce337ecf670693ce3.frag",
			],
			"size": 7084,
			"sha256":
				"a2b4b4ab578a3dba6b618ee3823a9356583a92f660b708a0aee86fc6f8449223",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"e0954a47d9b3310e7c46c646dd8e0539",
				"shaderGLES",
				"8b5e49e81992489d632c1cf3657b7b69.frag",
			],
			"size": 449,
			"sha256":
				"93f82118a5607f398c508800a76edb682e13635abef6689033d3187e7ae54c90",
		},
		{
			"segments": [
				"AmazingFeature_cross",
				"Library",
				"ShaderData",
				"06e27c3ca07134cec7c3301b4dfac82e",
				"shaderGLES",
				"e76978e02d6a976466bbc564fc5ee1d7.frag",
			],
			"size": 906,
			"sha256":
				"dcc7d0099398c18b89f75a274652f354034796847f073e9e14b7f5b0d19abec2",
		},
		{
			"segments": [
				"AmazingFeature_filter",
				"Library",
				"ShaderData",
				"aab2f5d87e9303f73286a49755673177",
				"shaderGLES",
				"fd85f1c3f4bb61e07cb4d9fcbae0482d.frag",
			],
			"size": 788,
			"sha256":
				"70f3e1eb83c21ba4ab3518f226deb9ce3cf3a28c14e01e13b9a9069f389c3179",
		},
	],
	"streams": [
		{
			"fps": 30,
			"rgbaAlpha": true,
			"strips": [
				{
					"directory": "AmazingFeature/seq/m",
					"prefix": "m",
					"digits": 2,
					"startIndex": 0,
					"frames": 8,
					"size": 104946,
					"width": 471,
					"height": 543,
					"sha256":
						"1916ae4cf6c1f8c8a9e1c2b3c1f21a8d68981ef4e38a7a1e907e1c268f3728ad",
				},
			],
		},
		{
			"fps": 30,
			"rgbaAlpha": true,
			"strips": [
				{
					"directory": "AmazingFeature/seq/p",
					"prefix": "p",
					"digits": 2,
					"startIndex": 0,
					"frames": 8,
					"size": 812636,
					"width": 471,
					"height": 543,
					"sha256":
						"27214cb4e261059a2b7c9858c8641e42edd7a318ae984dadf7dfc201e2725342",
				},
			],
		},
	],
	"cube": {
		"segments": ["AmazingFeature_filter", "texture", "filter1.3dl"],
		"size": 3803231,
		"sha256":
			"dc59072d7b86084775e3524feb8324ace46be84c97ceaffb0c346758d1ea73bd",
	},
};
