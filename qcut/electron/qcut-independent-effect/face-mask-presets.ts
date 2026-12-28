import { HAIR_LIGHTNING } from "./face-hair-lightning-preset.js";
import { CROSS_FLASH } from "./face-cross-flash-preset.js";
import { KIRA_BUTTERFLY } from "./face-kira-butterfly-preset.js";
import type { MaskProfile } from "./face-mask.js";
import { FACE_FILM_PROFILES } from "./face-film-presets.js";
import { FACE_CAMERA_PROFILES } from "./face-camera-presets.js";
import { FACE_GRADIENT_PROFILES } from "./face-gradient-presets.js";
import { PORTRAIT_GLASS } from "./portrait-glass-presets.js";
import { DIAMOND_BOKEH } from "./face-diamond-preset.js";
import { NEON_SIGNAL } from "./face-neon-signal-preset.js";
import { KIRA_BUBBLE } from "./face-kira-bubble-preset.js";
import { KIRA_FISH } from "./face-kira-fish-preset.js";
import { KIRA_LOVE } from "./face-kira-love-preset.js";
import { KIRA_GOLD } from "./face-kira-gold-preset.js";
export const MASK_PROFILES: readonly MaskProfile[] = [
	HAIR_LIGHTNING,
	CROSS_FLASH,
	KIRA_BUTTERFLY,
	DIAMOND_BOKEH,
	NEON_SIGNAL,
	KIRA_BUBBLE,
	KIRA_GOLD,
	KIRA_LOVE,
	KIRA_FISH,
	...PORTRAIT_GLASS,
	...FACE_GRADIENT_PROFILES,
	...FACE_CAMERA_PROFILES,
	...FACE_FILM_PROFILES,
	{
		"family": "face-prop",
		"kind": "face-mask",
		"effectId": "7399496114153590050",
		"name": "碎闪描边",
		"resourceId": "7130585329609740814",
		"packageHash": "8922adf551e9aa47c26f22aa6f59c561",
		"category": "7730",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_filter",
		"defaultValue": 0.6,
		"secondarySlider": "effects_adjust_color",
		"secondaryDefault": 0.55,
		"extraControls": [
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 0.4,
			},
		],
		"layout": "glitter",
		"mesh": {
			"segments": ["AmazingFeature", "mesh", "mask_faceuv22994_mesh.mesh"],
			"size": 45481,
			"sha256":
				"9e62d9a50050e6eb5f9288a071e7829481969ca099c0a23e618560822ab167d6",
		},
		"scripts": [
			{
				"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
				"size": 4780,
				"sha256":
					"8f8063e87687351bb7122aecaa1fa74fd65aa87138fc1af56cf3c97bf2089576",
			},
		],
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"918c50085f4feca099605e143fd5a35b",
					"shaderGLES",
					"9c970bd1d8d8462ca93865b8694345cc.frag",
				],
				"size": 890,
				"sha256":
					"dadd066532240e6d0ac5e855c2c29c1ebb5fdf9847a8365314e669c8608c7ded",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"7091c61918100ad5eee5b6fb6d81d94b",
					"shaderGLES",
					"8dacca52d9068ca52b4ab7cced84f334.frag",
				],
				"size": 913,
				"sha256":
					"87cf054c72f9eaeeb8c46f21076d801ca431dcfbe110c789799101e1b0bca0d2",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"0f4ee043855ed827735a352b4fd87b96",
					"shaderGLES",
					"226b9f6a19a4dbd715861739ad52789f.frag",
				],
				"size": 747,
				"sha256":
					"5c99ca386acf3d0e525e271287cca7531d7766c7e2e4c3080d1b353eaba6e027",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"0f4ee043855ed827735a352b4fd87b96",
					"shaderGLES",
					"226b9f6a19a4dbd715861739ad52789f.vert",
				],
				"size": 634,
				"sha256":
					"797229d1cc266d68ac057cb5a915013a47c8a47ff87ddba481cb530d1911284b",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"23d80941191655a669cad467a50808e2",
					"shaderGLES",
					"3840120c636b792d12dfea17c178129c.frag",
				],
				"size": 1310,
				"sha256":
					"15d12021eda223f2a48c6dec4dca63d0cbb599d1d2926076ffa64dfb9476c20c",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"23d80941191655a669cad467a50808e2",
					"shaderGLES",
					"3840120c636b792d12dfea17c178129c.vert",
				],
				"size": 980,
				"sha256":
					"5cceff5f30a3cee889e67b8045ef12fcc838d675aca2396962a8f7c99a4849bb",
			},
		],
		"images": [
			{
				"segments": ["AmazingFeature", "image", "mask.png"],
				"size": 2393,
				"sha256":
					"b8357dfe8cad8a57dde302be05529f8d8f666f8c9633ea692c14f0783dc7d0a1",
				"width": 50,
				"height": 50,
			},
			{
				"segments": ["AmazingFeature", "image", "filter.png"],
				"size": 311430,
				"sha256":
					"764a5f586b2487c517b46d78622c232a3bb02bfa4e14e2615b207b8c12790fe0",
				"width": 512,
				"height": 512,
			},
			{
				"segments": ["AmazingFeature", "image", "src0.png"],
				"size": 942052,
				"sha256":
					"ea5e2e62e489f92fbe490266992a6b09cb51640b7f0b1e096acd2f60741ba0be",
				"width": 1000,
				"height": 1000,
			},
		],
		"streams": [],
	},
	{
		"family": "face-prop",
		"kind": "face-mask",
		"effectId": "7399492311949774132",
		"name": "樱花飘落",
		"resourceId": "7207718227382637113",
		"packageHash": "c93982049f6c8730775b0cac6b52da7f",
		"category": "7729",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_luminance",
		"defaultValue": 0.8,
		"secondarySlider": "effects_adjust_blur",
		"secondaryDefault": 0.7,
		"extraControls": [
			{
				"key": "effects_adjust_filter",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.1,
			},
			{
				"key": "effects_adjust_size",
				"defaultValue": 0,
			},
		],
		"layout": "blossom",
		"mesh": {
			"segments": ["AmazingFeature", "mesh", "mask_faceuv22994_mesh.mesh"],
			"size": 45481,
			"sha256":
				"0f44f6092c63ac5e1789225afb138bf07a4cee280e5ed03a741769027661c0ea",
		},
		"scripts": [
			{
				"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
				"size": 6737,
				"sha256":
					"174760cd4dcae0c943dd384d79035f5d53441bfaf49238e4f528d402c29653b4",
			},
		],
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"11360d88717071b6faecbc2322dc099d",
					"shaderGLES",
					"d165a899ca16164f988ba3779db6a528.frag",
				],
				"size": 1065,
				"sha256":
					"50bd90a7846d689bad33e68f5d51fb39bdcee5c997c12808f227739c50545c41",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"2ae134a8af5ea97b9415892a81a44516",
					"shaderGLES",
					"4155cf79fa8ca8d1623111854939a5a4.frag",
				],
				"size": 837,
				"sha256":
					"78334b1080ae97c7f7c97cd06b5d398039c41114aa6f062d46eb0e12c954cd31",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"7d3ea15d487bacc813b40f23190de9f2",
					"shaderGLES",
					"acaf2e066b9abcbd071aab43384c0640.frag",
				],
				"size": 2065,
				"sha256":
					"ed343a28aa330decd70f5d42bb5348c59a63fb8aab573175319d6b54adbee7be",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"387aab23da44f119e717099658def8c6",
					"shaderGLES",
					"64deea00cb8e5961dd83c742d9814f58.frag",
				],
				"size": 1946,
				"sha256":
					"1d7ca7ba8b3579f5e1c8a94dc864de22c3fe1afeb2bfc1c409e00b0cb730933b",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"f7e8d14da74b138b03bdabbbf31785f0",
					"shaderGLES",
					"b6d480fbaca729459bade1ddfc40d803.frag",
				],
				"size": 1567,
				"sha256":
					"68a151a9b4390d232e6b041bf2475d2e14eb5021f190bc43402d231aa831a842",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"f7e8d14da74b138b03bdabbbf31785f0",
					"shaderGLES",
					"b6d480fbaca729459bade1ddfc40d803.vert",
				],
				"size": 366,
				"sha256":
					"fad70da349a5479a65e63e39b813ffb87840ee2c65a7bd774c32d9db53f39f83",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"beaab327e74bf4504cb39ca9d42206d8",
					"shaderGLES",
					"d130c313248acc0f98458bad6285450a.frag",
				],
				"size": 1968,
				"sha256":
					"9f7952871c02515e3a82672b3b0ec62446745663ca50461eff3175e6c63f508a",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"beaab327e74bf4504cb39ca9d42206d8",
					"shaderGLES",
					"d130c313248acc0f98458bad6285450a.vert",
				],
				"size": 1592,
				"sha256":
					"b74ec2673b337ed5d15d73351841d82548bb60b9f661294a01de4f0406219fce",
			},
		],
		"images": [
			{
				"segments": ["AmazingFeature", "image", "lipsMask.png"],
				"size": 11342,
				"sha256":
					"c511b362b6ae8bc6cfea9e42a40c198a97b53a0566f940ac3355af1f72cc2b08",
				"width": 1024,
				"height": 1024,
			},
		],
		"cubes": [
			{
				"segments": ["AmazingFeature", "texture", "filter_bg.3dl.vf"],
				"size": 3145738,
				"sha256":
					"69d7afd5eb02b955d893bd1bda051be7663f3533359349ac053dba70d4fa8d9d",
			},
			{
				"segments": ["AmazingFeature", "texture", "filter_lips.3dl.vf"],
				"size": 3145738,
				"sha256":
					"963c7947f3bb120dcf3e8904b3c769aa2381811251f08cede4273b250204c109",
			},
		],
		"streams": [
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/seq/bg1-1280",
						"prefix": "bg1-1280_",
						"digits": 2,
						"width": 720,
						"height": 720,
						"frames": 80,
						"size": 2952058,
						"sha256":
							"d0199f8617bcf396a6c4ebb9583001419bd2973d7048f8fe3a06b3e787a2aeb5",
					},
				],
				"paletteAlpha": true,
			},
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/seq/fg1-1280",
						"prefix": "fg1-1280_",
						"digits": 2,
						"width": 720,
						"height": 720,
						"frames": 80,
						"size": 1093657,
						"sha256":
							"773702067d6976894338528fe30dbbf8881300cbccf807c1730ea341f0ec5363",
					},
				],
				"paletteAlpha": true,
			},
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/seq/fg2-500",
						"prefix": "fg2-500_",
						"digits": 2,
						"width": 500,
						"height": 500,
						"frames": 80,
						"size": 2130540,
						"sha256":
							"146da1ce18bef4944c2763b3bc14d21eb6adb154c316454b9512cb06a478872c",
					},
				],
				"paletteAlpha": true,
			},
		],
	},

	{
		"family": "face-prop",
		"kind": "face-mask",
		"effectId": "7516818923518430489",
		"name": "OK墨镜",
		"resourceId": "7516818923518430489",
		"packageHash": "4e17247d7d8e7ee5f2768bacf68afcf5",
		"category": "34205",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_size",
		"defaultValue": 1,
		"lumiFill": true,
		"layout": "shades",
		"scripts": [
			{
				"segments": [
					"AmazingFeature",
					"lua",
					"LumiFamily",
					"LumiExportData.lua",
				],
				"size": 7237,
				"sha256":
					"e4976bb94bb8d94335ff555fa9b52d41feddd42d2fed4655c170783d3b7906c3",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiFaceFillSticker",
					"lua",
					"LumiFaceFillSticker.lua",
				],
				"size": 4276,
				"sha256":
					"f0a2e95b5ab4e59ba82ca76a62ab7d2795eff4da75028e4ee95286cd1138f86c",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiAnimSeqLoadAndCrop",
					"lua",
					"LumiAnimSeqLoadAndCrop.lua",
				],
				"size": 11118,
				"sha256":
					"4d55d27dab29ad06155d0ac3a80de2bcd1a28e4bacfd7bf27182f05e98d55278",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiLayer",
					"lua",
					"LumiLayer.lua",
				],
				"size": 15583,
				"sha256":
					"9eed41d069f1387843ac407e5ac701917861b7f7d4458aa4fde0cc517334a220",
			},
		],
		"mesh": {
			"segments": [
				"AmazingFeature",
				"effects",
				"LumiFaceFillSticker",
				"mesh",
				"trueMask.mesh",
			],
			"size": 45481,
			"sha256":
				"cf3c518517bedc0bcfd351ba10c4401cafa6aae70c6c6e0f1047685707dd2ec7",
		},
		"images": [
			{
				"segments": ["AmazingFeature", "resource", "images", "01-1.png"],
				"size": 682346,
				"sha256":
					"56348d43b818370e9f7f7158be1fb0241489b627930daaf0307ef8258ee69955",
				"width": 2000,
				"height": 2000,
			},
		],
		"shaders": [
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
					"LumiFaceFillSticker",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"c5a980dd51b24c117152df2522625f55.frag",
				],
				"size": 207,
				"sha256":
					"6601114f1fbf4646c016b008a9e6824c9bbeaa604c1e7e009636b82ee66c745a",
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
		],
		"streams": [],
	},

	{
		"family": "face-prop",
		"kind": "face-mask",
		"effectId": "7576934672241003838",
		"name": "黄绿交替",
		"resourceId": "7576934672241003838",
		"packageHash": "d989f6c11adb1cf1ca666e6ba5b139aa",
		"category": "31759",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 0.5,
			},
		],
		"layout": "alternating",
		"scripts": [
			{
				"segments": [
					"AmazingFeature",
					"lua",
					"LumiFamily",
					"LumiExportData.lua",
				],
				"size": 16360,
				"sha256":
					"8227a8d5529eefe3cd42f510d4a0c1cb1545dbd286c9d40c6370d4a0588fbbd1",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiFaceFillSticker",
					"lua",
					"LumiFaceFillSticker.lua",
				],
				"size": 4398,
				"sha256":
					"13f7025decaa52b4ea8c1249690fd7c596e722618f1944f5bcfb889441a5fcd8",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiFill",
					"lua",
					"LumiFill.lua",
				],
				"size": 2766,
				"sha256":
					"aa12acc8ff0b72edbe775bc09e6764d74c72f1a20ef44fea5f0c31b2e1d60b83",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiGaussianBlur",
					"lua",
					"ScriptCompGaussianBlur.lua",
				],
				"size": 11555,
				"sha256":
					"5837789715c95330ceb255a4ee4f94d1b0a616190fe9fa0e6e41f93cc62b10bc",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiLayer",
					"lua",
					"LumiLayer.lua",
				],
				"size": 15583,
				"sha256":
					"9eed41d069f1387843ac407e5ac701917861b7f7d4458aa4fde0cc517334a220",
			},
		],
		"mesh": {
			"segments": [
				"AmazingFeature",
				"effects",
				"LumiFaceFillSticker",
				"mesh",
				"trueMask.mesh",
			],
			"size": 45481,
			"sha256":
				"85109f8014aa9eac83fb2506804670ff78b746084f48e1b703cdadff9e8c359d",
		},
		"images": [
			{
				"segments": ["AmazingFeature", "resource", "images", "bzrl.png"],
				"size": 21907,
				"sha256":
					"95706ec401503fd9c7bffa92ffa5619659d4d0d8228bc52be1560cfd76a4ff9a",
				"width": 720,
				"height": 720,
			},
		],
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiFaceFillSticker",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"99938fc52d3970071a3d406f9caff75b.frag",
				],
				"size": 623,
				"sha256":
					"b834de7129e4d65a9f08ae8209ac9d726cc044ed0622cc0f220b60fb2af12fef",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiFaceFillSticker",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"c5a980dd51b24c117152df2522625f55.frag",
				],
				"size": 201,
				"sha256":
					"1a0ab5a76b7036edf39d74dcc547c36abcfbc11b2a7b6467ac87054a045ed774",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiFill",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"d1bebb0dbe4f9d4ad345f03a2ffd3029.frag",
				],
				"size": 2154,
				"sha256":
					"edb2d23aa4c56b38a3579179e140314a73355c54def680e40f85561267c46af2",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiGaussianBlur",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"3cdb1c4f5b7f78cd677e4d9e4208c2f6.frag",
				],
				"size": 4189,
				"sha256":
					"e29ce68714d322f2caedddba9cab45e4e04f228da584af8273fb26e1d15dc9c7",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiGaussianBlur",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"fb87d49c516c36d90d1c3bd5cd8dfdc4.frag",
				],
				"size": 4153,
				"sha256":
					"44c9b16e34754437997911f28b52bb2e5013e08cae27f0f8edbba2704ad0ec08",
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
				"size": 8166,
				"sha256":
					"53794f124fd81d900f49ca34630108277aaab69b2844c06a14255d5cb1648025",
			},
		],
		"streams": [],
		"lumiFill": true,
	},

	{
		"family": "face-prop",
		"kind": "face-mask",
		"effectId": "7537164499921603864",
		"name": "人脸风扇",
		"resourceId": "7537164499921603864",
		"packageHash": "751e292a26ccbb5d1e2222a1bc99be34",
		"category": "34205",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 1,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0.33,
		"extraControls": [
			{
				"key": "effects_adjust_background_animation",
				"defaultValue": 1,
			},
		],
		"layout": "fan",
		"projection": "base",
		"lumiFill": true,
		"scripts": [
			{
				"segments": [
					"AmazingFeature",
					"lua",
					"LumiFamily",
					"LumiExportData.lua",
				],
				"size": 6576,
				"sha256":
					"ca2b43959c1194616b706f5743e2029380df140cbcf55317de8be808c40927c8",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiAnimSeqFace",
					"lua",
					"LumiAnimSeqFace.lua",
				],
				"size": 13669,
				"sha256":
					"5768571ce69b72d636c7b8492ef86c7a9bca75f59d94bde4d388b6fc61575859",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiFaceFillSticker",
					"lua",
					"LumiFaceFillSticker.lua",
				],
				"size": 4276,
				"sha256":
					"f0a2e95b5ab4e59ba82ca76a62ab7d2795eff4da75028e4ee95286cd1138f86c",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiFill",
					"lua",
					"LumiFill.lua",
				],
				"size": 2766,
				"sha256":
					"aa12acc8ff0b72edbe775bc09e6764d74c72f1a20ef44fea5f0c31b2e1d60b83",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiLayer",
					"lua",
					"LumiLayer.lua",
				],
				"size": 16770,
				"sha256":
					"2840cc9db32da4e47e909a940841cc95011ed1582e0624ce6ce3c4e2ade42362",
			},
		],
		"mesh": {
			"segments": [
				"AmazingFeature",
				"effects",
				"LumiFaceFillSticker",
				"mesh",
				"trueMask.mesh",
			],
			"size": 32976,
			"sha256":
				"b2618c81cb76cafbfd6139da0b40bebcc77a4a7e0166d1e76d286b3d281ec2ac",
		},
		"images": [
			{
				"segments": ["AmazingFeature", "resource", "images", "bzrl.png"],
				"size": 21907,
				"sha256":
					"95706ec401503fd9c7bffa92ffa5619659d4d0d8228bc52be1560cfd76a4ff9a",
				"width": 720,
				"height": 720,
			},
			{
				"segments": ["AmazingFeature", "resource", "images", "shanye.png"],
				"size": 198645,
				"sha256":
					"f1860a5c04a1a12559a2cdccd9e95e94377d0f51dbcfd6596e3de3d8289a1d50",
				"width": 800,
				"height": 800,
			},
			{
				"segments": ["AmazingFeature", "resource", "images", "dianshan.png"],
				"size": 395716,
				"sha256":
					"9a53949d0fdf8f8cb9d6bb1796e656e93aa12312a0095bd3c956b94c7e994486",
				"width": 800,
				"height": 800,
			},
		],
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
					"LumiFaceFillSticker",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"c5a980dd51b24c117152df2522625f55.frag",
				],
				"size": 207,
				"sha256":
					"6601114f1fbf4646c016b008a9e6824c9bbeaa604c1e7e009636b82ee66c745a",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiFill",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"d1bebb0dbe4f9d4ad345f03a2ffd3029.frag",
				],
				"size": 2154,
				"sha256":
					"edb2d23aa4c56b38a3579179e140314a73355c54def680e40f85561267c46af2",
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
		],
		"streams": [],
	},

	{
		"family": "face-prop",
		"kind": "face-mask",
		"effectId": "7587384072759037246",
		"name": "醒狮献瑞",
		"resourceId": "7587384072759037246",
		"packageHash": "2234ac848048aa11c64ea5e2aa0a33a1",
		"category": "34205",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_horizontal_shift",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_vertical_shift",
				"defaultValue": 0.5,
			},
		],
		"streams": [
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/shizitou",
						"prefix": "shizt",
						"digits": 7,
						"width": 666,
						"height": 666,
						"frames": 100,
						"size": 6339906,
						"sha256":
							"8a27c9ca7ba5436a76cc223e13b76efc2be1de3356e1d88f4ca40a502ca63c2a",
						"startIndex": 6600000,
					},
				],
				"straightAlpha": true,
			},
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/Z86",
						"prefix": "Z86_",
						"digits": 5,
						"width": 400,
						"height": 400,
						"frames": 95,
						"size": 3450794,
						"sha256":
							"fe644d1f87cf8dcfb5413645665b727e7591225355933caa9dccafecda297745",
					},
				],
				"rgbaAlpha": true,
			},
		],
		"layout": "lion",
		"projection": "base",
		"lumiFill": true,
		"scripts": [
			{
				"segments": [
					"AmazingFeature",
					"lua",
					"LumiFamily",
					"LumiExportData.lua",
				],
				"size": 12788,
				"sha256":
					"b729b850657bd6df081832f5e7fe5f836bd04e27fd1a825800447f4e2f670dfa",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiAnimSeqFace",
					"lua",
					"LumiAnimSeqFace.lua",
				],
				"size": 13669,
				"sha256":
					"5768571ce69b72d636c7b8492ef86c7a9bca75f59d94bde4d388b6fc61575859",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiAnimSeqLoadAndCrop",
					"lua",
					"LumiAnimSeqLoadAndCrop.lua",
				],
				"size": 11218,
				"sha256":
					"58ba21e40750ca96148a1c64efb2c4061dfbef028d6d119b96ccaed6f5c20bbc",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"LumiLayer",
					"lua",
					"LumiLayer.lua",
				],
				"size": 15583,
				"sha256":
					"9eed41d069f1387843ac407e5ac701917861b7f7d4458aa4fde0cc517334a220",
			},
		],
		"mesh": {
			"segments": [
				"AmazingFeature",
				"effects",
				"LumiFaceFillSticker",
				"mesh",
				"trueMask.mesh",
			],
			"size": 45481,
			"sha256":
				"85109f8014aa9eac83fb2506804670ff78b746084f48e1b703cdadff9e8c359d",
		},
		"images": [],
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
					"LumiLayer",
					"xshader",
					"shaderLib",
					"shaderGLES",
					"311011f458f3dd960d75dc31e1ae2f74.frag",
				],
				"size": 7105,
				"sha256":
					"57b0d3a4fb4ccce838ee5209d16ffc75d46a796af745abe9e5f1a318d24374ed",
			},
		],
	},
];
