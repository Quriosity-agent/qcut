import type { SeekPreset } from "./seek-presets.js";
export const SEEK_LIGHT_PRESETS = [
	{
		"family": "seek",
		"kind": "uneasy",
		"effectId": "7399492307516525839",
		"name": "不对劲",
		"resourceId": "6940134524642660895",
		"packageHash": "a0171165331d9ae4d83801ada378246c",
		"category": "27966",
		"vip": false,
		"slider": "",
		"defaultValue": 0,
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/bc4f376af3ec19f335548b74c8b650f1/shaderGLES/afcc386509a126db427b140b5dc1d16a.frag",
			"size": 366,
			"sha256":
				"9cc9ed6fe37b3af72ed2860461aad529cf8e9544b932bb4d98c05f52d249e1f8",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/08a1294e544b2f75adf33f06a2f9dfc0/shaderGLES/d72b69c939e65be2b59404b1178d3236.frag",
				"size": 1301,
				"sha256":
					"ca7396fca71e8cfabf9e36de75bd78f0d222f8d5bb41054dfdd14e4d10f7cee8",
			},
		],
		"textures": [
			{
				"name": "inputImageTexture2",
				"width": 512,
				"height": 512,
				"file": "AmazingFeature/image/filter.png",
				"size": 160882,
				"sha256":
					"c85bb11a4dd81b156904ef75cc4402eb841d01d9d5616acc2fb53278fcac4093",
			},
		],
	},
	{
		"family": "seek",
		"kind": "angel-rays",
		"effectId": "7399491788832083200",
		"name": "天使光",
		"resourceId": "6721949326022545928",
		"packageHash": "a12b7c3040985a31f5d95e78f961262a",
		"category": "39547",
		"vip": false,
		"slider": "effects_adjust_intensity",
		"defaultValue": 1,
		"fragment": {
			"file":
				"amazingfeature/Library/ShaderData/2056a9378b6c4d1295cf63f46ec1e859/shaderGLES/1bff164935e80da7bd931563ffc855bd.frag",
			"size": 11233,
			"sha256":
				"7f069736772354db976f75898ce5e0aa052ca16aa315eada0deae3316cacb681",
		},
		"stages": [
			{
				"file":
					"amazingfeature/Library/ShaderData/40ffd58185291d7c08ab2d479b3c002a/shaderGLES/d666c76314a47d268fbec05cc079e24b.frag",
				"size": 3790,
				"sha256":
					"5bc9b22b209da924f5dd8907e2415f16b443e760b10f92d93ae27cd440de162e",
			},
		],
		"textures": [
			{
				"name": "blendTexture",
				"width": 300,
				"height": 300,
				"file": "amazingfeature/image/clipname1_000.png",
				"size": 1098,
				"sha256":
					"f90344dc5a2ede1160153e9ecd0e8c635d6ea4d75396001eda5d6193367dbcc4",
			},
		],
	},
	{
		"family": "seek",
		"kind": "mermaid",
		"effectId": "7399494127672446223",
		"name": "人鱼滤镜",
		"resourceId": "6766876614862049795",
		"packageHash": "53d26ff56acd7906b45455112e44daf0",
		"category": "7730",
		"vip": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_horizontal_chromatic",
		"secondaryDefault": 0.75,
		"extraControls": [
			{
				"key": "effects_adjust_vertical_chromatic",
				"defaultValue": 0.75,
			},
			{
				"key": "effects_adjust_range",
				"defaultValue": 1,
			},
		],
		"fragment": {
			"file":
				"amazingfeature/Library/ShaderData/9ca58ac4b8e9d6232079fd955f249fd3/shaderGLES/410970ba2ee09f4122429da808afe9cb.frag",
			"size": 735,
			"sha256":
				"c23cf98e9c642c93e4d48744f72eee3c5a80b4a62a14ba7c1216aa1ce73df404",
		},
		"stages": [
			{
				"file":
					"amazingfeature/Library/ShaderData/4289419101fbbacef0685444ac060dec/shaderGLES/dbe15b11bdc8e8740f3e0d74137af3ff.frag",
				"size": 968,
				"sha256":
					"2d70c41da8ca36c227825a94a5a682aa7b31c00d1f6b7a7c14952068fc486b7b",
			},
			{
				"file":
					"amazingfeature/Library/ShaderData/ddd48e4500fdc8d61793da13307a050e/shaderGLES/8f1cf6fdb5e311da862041598ded7aab.frag",
				"size": 1649,
				"sha256":
					"fdbf75fafb400df9bb4dd0b84a87009762d1b2409c382975e22a3756df40488f",
			},
		],
		"textures": [],
		"animation": {
			"file": "amazingfeature/lua/SeekModeScript.lua",
			"size": 8722,
			"sha256":
				"69914484111229ebc0a37bb01a19befad9313faa7bb45168c84ad7725289c82c",
		},
	},
] as const satisfies readonly SeekPreset[];
export type SeekLightKind = (typeof SEEK_LIGHT_PRESETS)[number]["kind"];
