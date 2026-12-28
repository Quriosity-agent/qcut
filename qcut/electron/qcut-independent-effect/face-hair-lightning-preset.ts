import type { MaskProfile } from "./face-mask.js";
export const HAIR_LIGHTNING: MaskProfile = {
	"family": "face-prop",
	"kind": "face-mask",
	"effectId": "7399497796056927523",
	"name": "闪电",
	"resourceId": "7088198349324554766",
	"packageHash": "94bae76ee62970d4e7d880e1c3d6d47c",
	"category": "34205",
	"vip": true,
	"defaultDurationMs": 3000,
	"requiresMatte": false,
	"slider": "effects_adjust_color",
	"defaultValue": 0,
	"secondarySlider": "effects_adjust_speed",
	"secondaryDefault": 0.1,
	"extraControls": [
		{
			"key": "effects_adjust_intensity",
			"defaultValue": 1,
		},
		{
			"key": "effects_adjust_filter",
			"defaultValue": 0.7,
		},
	],
	"layout": "hair-lightning",
	"mesh": {
		"segments": [
			"AmazingFeature",
			"mesh",
			"maskV2FaceU_V2_nqop_1649858518.mesh",
		],
		"size": 45481,
		"sha256":
			"f49a2c90381cc30210e6e5996287ebc9f3d7224ac29c65fa36b5b3518c5a54d1",
	},
	"scripts": [
		{
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 3151,
			"sha256":
				"41444eb4939199894f137e35abaea150c28f827811a1b106b422551895837386",
		},
		{
			"segments": ["AmazingFeature", "lua", "EffectFaceMakeupSystemScript.lua"],
			"size": 3297,
			"sha256":
				"3473695328e0ffae69dab8ae8b597c0b8cbdb550b938f4e261b9e1af9a74805c",
		},
		{
			"segments": ["AmazingFeature", "main.scene"],
			"size": 9576,
			"sha256":
				"2d9937a56ef2495208d32f52b75b35f7d826ae8d45e3758ef72d9b26255d0c80",
		},
		{
			"segments": ["AmazingFeature", "mesh", "head.mesh"],
			"size": 53131,
			"sha256":
				"4548c8b9f6338d1cd7ef3e8f642e86f4712130b72be34eb9be94e79eeaba41c7",
		},
		{
			"segments": ["AmazingFeature", "seq", "lighting", "lighting.seq"],
			"size": 13875,
			"sha256":
				"ebb2fa266ab52ec81247491f98657499e4fa19acbf89c4da120b967c7607a0b8",
		},
	],
	"shaders": [
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"66df714816dc8f313b16ad31871fad12",
				"shaderGLES",
				"3caad2d6c780f02c2a47981b99ee2e6d.frag",
			],
			"size": 7895,
			"sha256":
				"8250b474fb4606cb45f3c08fb89d5d78d170632098f0addca5aa72ab7b6cae74",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"3fd46f32fbe757b9c0368d4478fb05a4",
				"shaderGLES",
				"ce16bfdaadbc96fd0641f31596381674.frag",
			],
			"size": 938,
			"sha256":
				"0e17748ee1dbfc24aca3af9a5e34d6d055ed448d9f83ee7cf4bbed2a391cf25e",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"99b5e646ac61babef197eb8b5621cddc",
				"shaderGLES",
				"0690905f14264ff6161a39b4100381f5.frag",
			],
			"size": 1679,
			"sha256":
				"4ffb2c6128380d4cf7ee3d303d9d62fee09c461506ba74a01765c39e20ef00c4",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"99b5e646ac61babef197eb8b5621cddc",
				"shaderGLES",
				"0690905f14264ff6161a39b4100381f5.vert",
			],
			"size": 336,
			"sha256":
				"9fc551470c1c049d67dab4e14fb983222cdda0c11241714a8cb8dfe8ff608b36",
		},
	],
	"images": [
		{
			"segments": ["AmazingFeature", "image", "face.png"],
			"size": 23403,
			"sha256":
				"68459850c9e8e885a3459a78735cd2d26c226e438329d28d02802f0d37a71e43",
			"width": 500,
			"height": 500,
		},
		{
			"segments": ["AmazingFeature", "image", "filter.png"],
			"size": 247943,
			"sha256":
				"bf07eb3e12b8b1bf96b1708aef8bc959b66a47233c8e8e8bc4895324a5f37b91",
			"width": 512,
			"height": 512,
		},
	],
	"streams": [
		{
			"fps": 30,
			"paletteAlpha": true,
			"strips": [
				{
					"directory": "AmazingFeature/seq/lighting",
					"prefix": "lighting_",
					"startIndex": 0,
					"frames": 40,
					"digits": 2,
					"width": 800,
					"height": 800,
					"size": 2176735,
					"sha256":
						"ddd8069a0c7182b2ef73fc2365b2efc714e746dfcb2f25bf70b190c0969f182b",
				},
			],
		},
	],
	"projection": "sprite",
};
