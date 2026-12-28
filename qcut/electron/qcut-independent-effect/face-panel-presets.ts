import { MULTICAM } from "./face-multicam-preset.js";
import { FOCUS_PLATE } from "./face-focus-plate-preset.js";
import { TORN_PAPER } from "./face-torn-paper-preset.js";
import { CAMERA_ZOOM } from "./face-zoom-preset.js";
import { VIEWFINDER } from "./face-viewfinder-preset.js";
import type { PanelProfile } from "./face-panel.js";
export const PANEL_PROFILES: readonly PanelProfile[] = [
	MULTICAM,
	FOCUS_PLATE,
	TORN_PAPER,
	CAMERA_ZOOM,
	VIEWFINDER,
	{
		"family": "face-prop",
		"kind": "face-panel",
		"effectId": "7399498016597593384",
		"name": "彩色负片",
		"resourceId": "7035876641083494926",
		"packageHash": "680e725544e213988e3306b4b9a2f8c1",
		"category": "38501",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_size",
		"defaultValue": 0.4,
		"secondarySlider": "effects_adjust_speed",
		"secondaryDefault": 0.33,
		"layout": "negative",
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 3297,
			"sha256":
				"1225b6368771ee72bf57ebb77de77c685f07ff769cb969092c03614b48e15010",
		},
		"images": [
			{
				"segments": ["AmazingFeature", "seq", "test", "test1.png"],
				"size": 16257,
				"sha256":
					"03d60e3297176bd93bf6c379e267dc54054a8efd633fb045e6f08ceaefe474f2",
				"width": 366,
				"height": 650,
			},
			{
				"segments": ["AmazingFeature", "seq", "test", "test2.png"],
				"size": 8961,
				"sha256":
					"07cfdb9a58f30f7e5c4d1b87b8feb6b92a3b174cb451fe3bfd134996de1b6bac",
				"width": 394,
				"height": 700,
			},
			{
				"segments": ["AmazingFeature", "seq", "test", "test3.png"],
				"size": 7456,
				"sha256":
					"fca44474b3440d998222a2702a641f04c429957c282ff3de4155c8ce8a6d53ae",
				"width": 394,
				"height": 700,
			},
			{
				"segments": ["AmazingFeature", "seq", "test", "test4.png"],
				"size": 11168,
				"sha256":
					"3e42c8a982e0bb142f53a48550dc528816247b535ab9c4b160aec6e697acdf2d",
				"width": 394,
				"height": 700,
			},
		],
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"1edef37e8b5a1d9c0d9002644c80512b",
					"shaderGLES",
					"48e5b96aa13e4a57cec19cab8b8c6ed4.frag",
				],
				"size": 644,
				"sha256":
					"cc4d4ef46fb66ff94e974b071d1a857cbb120b583a3aaee956e2cbe1ac762b1f",
			},
		],
		"streams": [],
	},
	{
		"family": "face-prop",
		"kind": "face-panel",
		"effectId": "7395461199065926946",
		"name": "灵魂出走",
		"resourceId": "6994263736991093278",
		"packageHash": "b78e2e42d51b354ad3a2c9af04da43f1",
		"category": "31759",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.6,
		"extraControls": [
			{
				"key": "sticker",
				"defaultValue": 1,
			},
		],
		"streams": [
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/seq/blue1",
						"prefix": "blue1_",
						"digits": 3,
						"width": 720,
						"height": 1280,
						"frames": 30,
						"size": 359017,
						"sha256":
							"463b063c0447c92955369f82f0c75fd351864e4c929277459e0a7786ffa69ad1",
					},
				],
				"paletteAlpha": true,
			},
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/seq/blue2",
						"prefix": "blue2_",
						"digits": 3,
						"width": 720,
						"height": 1280,
						"frames": 30,
						"size": 277962,
						"sha256":
							"c9fe328b662d0c64f3d0188ae59d42fccddfaa603f38e4b746d4880fceaf25e1",
					},
				],
				"paletteAlpha": true,
			},
		],
		"layout": "spirit",
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 4610,
			"sha256":
				"8ee6b9bcbeb2c6c513225f18c37595928c4b288817958b3b27e192967fb37299",
		},
		"images": [],
		"shaders": [
			{
				"segments": ["AmazingFeature", "xshader", "CenterCrop.frag"],
				"size": 535,
				"sha256":
					"df236326560edad3d4c867ce8335eae0b2a8c51bd203045ba42578e35d041239",
			},
			{
				"segments": ["AmazingFeature", "xshader", "Fly.frag"],
				"size": 11519,
				"sha256":
					"7831c0264cc92b93a19f3c78692c280a0334fa5a78e100ff3ee38b56449a3476",
			},
			{
				"segments": ["AmazingFeature", "xshader", "Soul.frag"],
				"size": 609,
				"sha256":
					"d322e49b3f77c81b8be33ab6cd5dd69f0cf7d5b87aacc55640c21c94c6feb3a6",
			},
			{
				"segments": ["AmazingFeature", "xshader", "gles2_yvsong.frag"],
				"size": 336,
				"sha256":
					"b1dc51070f2e4dd0818e328fd87307ddb268d875deca63dd765572b641437e1a",
			},
		],
	},
	{
		"family": "face-prop",
		"kind": "face-panel",
		"effectId": "7399499265770261794",
		"name": "局部扭曲",
		"resourceId": "7038521452668129822",
		"packageHash": "47282dfa720bb7b69e75840e7f84b144",
		"category": "38501",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_intensity",
		"defaultValue": 1,
		"secondarySlider": "effects_adjust_speed",
		"secondaryDefault": 0.5,
		"layout": "ripple",
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 2681,
			"sha256":
				"e971d8e495c39868c8247fb4a4f39d1ee8b4be605e67caa65c5b6f289db58caa",
		},
		"images": [],
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"46f97d09776b1e93a0cb729105b25055",
					"shaderGLES",
					"77036bac1f824019d659b97f1f036c65.frag",
				],
				"size": 2107,
				"sha256":
					"140312c0e59c67f11426df16bb90d8e42411d9a8590868d1e397b23bca666d8d",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"f4b646f043545f1f4db14ff47312478b",
					"shaderGLES",
					"be6340364bd649b26a9c5b3e07147c4b.frag",
				],
				"size": 423,
				"sha256":
					"ad8bc3032174fd33341ea8a5d7ad84a5c8ecf29daad28e5d015df0d5a4abc464",
			},
		],
		"streams": [],
	},
	{
		"family": "face-prop",
		"kind": "face-panel",
		"effectId": "7395461181126774016",
		"name": "流口水",
		"resourceId": "7072912940101276196",
		"packageHash": "1f5b828ddfbd0874ca9c872f22f66d75",
		"category": "31759",
		"vip": false,
		"defaultDurationMs": 2000,
		"requiresMatte": false,
		"slider": "effects_adjust_vertical_shift",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_rotate",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_size",
				"defaultValue": 0.8,
			},
		],
		"streams": [
			{
				"fps": 16,
				"strips": [
					{
						"directory": "AmazingFeature/seq/lks",
						"prefix": "lks_",
						"digits": 2,
						"width": 321,
						"height": 720,
						"frames": 34,
						"size": 297173,
						"sha256":
							"88284099c0c04274f4cd6724d36a3c1c6faa7323206202f5bfa3b50feeb90b98",
					},
				],
				"rgbaAlpha": true,
			},
		],
		"layout": "mouth",
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 2409,
			"sha256":
				"f143e9ed5db41a850f2cbd54aba84c4a26f69435d652f70cba50f0792a354da2",
		},
		"images": [],
		"shaders": [],
	},
	{
		"family": "face-prop",
		"kind": "face-panel",
		"effectId": "7399497392506162484",
		"name": "阴暗面",
		"resourceId": "7000679723906896397",
		"packageHash": "d361bd506cd0a1b871ca10928b7003c9",
		"category": "34205",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_size",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_color",
		"secondaryDefault": 1,
		"extraControls": [
			{
				"key": "effects_adjust_vertical_shift",
				"defaultValue": 0.5,
			},
		],
		"streams": [
			{
				"fps": 16,
				"strips": [
					{
						"directory": "cleanAvatar3D/seq/emolian1",
						"prefix": "emolian1_",
						"digits": 5,
						"width": 400,
						"height": 400,
						"frames": 4,
						"size": 77644,
						"sha256":
							"161d2a84c93daed32994f40cbdd84574e1f15afcb7442e15d72f7ac5531a6fcb",
						"startIndex": 110,
					},
				],
				"paletteAlpha": true,
			},
		],
		"layout": "shadow",
		"script": {
			"segments": ["cleanAvatar3D", "lua", "anim", "SeekModeScript.lua"],
			"size": 2137,
			"sha256":
				"2e8e7bd992cb294e195b077fa7021869b0d22d67d8c51b2155d3cd2b8bef9679",
		},
		"images": [],
		"shaders": [
			{
				"segments": [
					"cleanAvatar3D",
					"Library",
					"ShaderData",
					"092b5e37fb1acaeac58be43883dd28e2",
					"shaderGLES",
					"f12f848659129009f5a7a11caa41842c.frag",
				],
				"size": 4203,
				"sha256":
					"724eef8c5ce03d005cee8b22304750e7ba7ac90de4c76011458550752fdc71c9",
			},
			{
				"segments": [
					"cleanAvatar3D",
					"Library",
					"ShaderData",
					"93161c2f699c810ab95ab143e70aad50",
					"shaderGLES",
					"a928ab4af187ae6f44cacc8595018ee5.frag",
				],
				"size": 423,
				"sha256":
					"f98472fa651897592bb4bf9f02dcb697b38663522e14e87364d638da0dbf1a63",
			},
			{
				"segments": [
					"cleanAvatar3D",
					"Library",
					"ShaderData",
					"ab006f98c1e791f5cd3c1af53eb3ff9c",
					"shaderGLES",
					"b9bff5fb1ac9938c49f746738c72d8a6.frag",
				],
				"size": 1019,
				"sha256":
					"2664051ae600dfbeabe763e55529dfd2a444513892cc7e45c82a055b4cde9f09",
			},
		],
	},

	{
		"family": "face-prop",
		"kind": "face-panel",
		"effectId": "7540464443738869017",
		"name": "石化了",
		"resourceId": "7540464443738869017",
		"packageHash": "7fc29d76336bc75865a7375289eb7c5d",
		"category": "31759",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_size",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_background_animation",
		"secondaryDefault": 0.5,
		"streams": [
			{
				"fps": 24,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/zhezhao",
						"prefix": "zhezhao_",
						"digits": 5,
						"width": 500,
						"height": 500,
						"frames": 72,
						"size": 252602,
						"sha256":
							"c370992ce5cede4b12a3e0aece8fa1248517d81e7d43d58744cba5f7ca1ed8b3",
						"startIndex": 10,
					},
				],
				"rgbaAlpha": true,
			},
			{
				"fps": 24,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/shitou",
						"prefix": "shitou_",
						"digits": 5,
						"width": 500,
						"height": 500,
						"frames": 72,
						"size": 118009,
						"sha256":
							"5060a93399064c9fb4eec03b369c8aefeac39497169c899ddc58a82dddfd057f",
					},
				],
				"rgbaAlpha": true,
			},
			{
				"fps": 24,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/liehen",
						"prefix": "liehen_",
						"digits": 5,
						"width": 500,
						"height": 500,
						"frames": 72,
						"size": 1006488,
						"sha256":
							"a778a283e143bdf135a9012ba94d057ebdff4dd4c0b3150edf1986d70fad8e01",
					},
				],
				"rgbaAlpha": true,
			},
		],
		"layout": "stone",
		"script": {
			"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiExportData.lua"],
			"size": 15885,
			"sha256":
				"6029fcf86802360c2cf1ece6249f38394e812a04b3ac1447776cf57740390dc9",
		},
		"shaders": [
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
					"LumiMatting",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"b7f678c077cbaa20d133605093bac99a.frag",
				],
				"size": 2533,
				"sha256":
					"f101c351cd85688f24ad03b87a17b3e7f824bc60c8e610e149ed5996c52a218d",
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
				"size": 43233,
				"sha256":
					"046d08e29661630421ed8791452b73cec9460225ce784cf1e3ff462b6b39a9a1",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiDirectionalBlurs",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"055a9fb689e266e9355cbb5563ef4324.frag",
				],
				"size": 4385,
				"sha256":
					"1da1713995197fd367ceac1eda967822e8589558e1486d99017ea2e264f98d11",
			},
		],
		"images": [],
	},
];
