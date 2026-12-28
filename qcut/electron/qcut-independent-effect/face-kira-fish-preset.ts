import type { MaskProfile } from "./face-mask.js";
export const KIRA_FISH: MaskProfile = {
	"family": "face-prop",
	"kind": "face-mask",
	"effectId": "7399496426172075316",
	"name": "星光鱼眼",
	"resourceId": "7122346618396873229",
	"packageHash": "54bc36ba75aba00b5ba062b8f436599c",
	"category": "7731",
	"vip": true,
	"defaultDurationMs": 3000,
	"requiresMatte": false,
	"slider": "effects_adjust_size",
	"defaultValue": 0.3499999940395355,
	"secondarySlider": "effects_adjust_horizontal_shift",
	"secondaryDefault": 0.5,
	"extraControls": [
		{
			"key": "effects_adjust_number",
			"defaultValue": 0.15,
		},
		{
			"key": "effects_adjust_intensity",
			"defaultValue": 0.6000000238418579,
		},
		{
			"key": "effects_adjust_filter",
			"defaultValue": 0.4,
		},
		{
			"key": "effects_adjust_texture",
			"defaultValue": 0.8,
		},
	],
	"layout": "kira-fish",
	"mesh": {
		"segments": ["AmazingFeature", "mesh", "mask_faceuv22994_mesh.mesh"],
		"size": 45320,
		"sha256":
			"edb4c2f1399bfd25975934934dab8c75032ef3e6645abd8d15f8cafe336019c1",
	},
	"scripts": [
		{
			"segments": [
				"AmazingFeature",
				"prefabs",
				"kira_AmazingFeature",
				"lua",
				"Script1626078584.lua",
			],
			"size": 13943,
			"sha256":
				"3486101893a332299d72201810173a88774490e2e7c3eb03a96ce87e51f4559a",
		},
		{
			"segments": [
				"AmazingFeature",
				"prefabs",
				"yuyan_yuyan",
				"yuyan_prefabs",
				"fish_eye_yuyan",
				"lua",
				"SeekModeScript.lua",
			],
			"size": 10393,
			"sha256":
				"836249ff9917aa2f71b07df16a61681891f4bd3b9d41730bd0aaee410e5572ac",
		},
		{
			"segments": [
				"AmazingFeature",
				"prefabs",
				"yuyan_yuyan",
				"yuyan_prefabs",
				"ccd_BlurAndSharp_amaz",
				"lua",
				"SeekModeScript.lua",
			],
			"size": 5304,
			"sha256":
				"de8972694fdcc177011b5b835dc312c8ac622a78523c5b50fd8fad2f1871a93e",
		},
	],
	"shaders": [
		{
			"segments": [
				"AmazingFeature",
				"prefabs",
				"kira_AmazingFeature",
				"xshader",
				"pass12.frag",
			],
			"size": 2889,
			"sha256":
				"15845c64fcab0ce052443e28e0c1262386a68ee1597f747f54bdb1c4a043bbab",
		},
		{
			"segments": [
				"AmazingFeature",
				"prefabs",
				"kira_AmazingFeature",
				"xshader",
				"pass6.frag",
			],
			"size": 1369,
			"sha256":
				"6d4c556ddbee840150c457bebff6b5da947b234a855c027d3de9a78db217e5ab",
		},
		{
			"segments": [
				"AmazingFeature",
				"prefabs",
				"kira_AmazingFeature",
				"xshader",
				"quad1.frag",
			],
			"size": 4592,
			"sha256":
				"b2b9c1afda109a915f044bd21b5bcff0de11620ccb9a059729bf472cf87a7539",
		},
		{
			"segments": [
				"AmazingFeature",
				"prefabs",
				"yuyan_yuyan",
				"yuyan_prefabs",
				"ccd_BlurAndSharp_amaz",
				"xshader",
				"findEdge.frag",
			],
			"size": 1477,
			"sha256":
				"0baa4b009390ca5dc5d63cbe2a155bd3c3add7324ebb827a8f1b3d8ac24a42c4",
		},
		{
			"segments": [
				"AmazingFeature",
				"prefabs",
				"yuyan_yuyan",
				"yuyan_prefabs",
				"ccd_BlurAndSharp_amaz",
				"xshader",
				"gaussBlur.frag",
			],
			"size": 707,
			"sha256":
				"26b78d8f54b274d6e2f73aa46bc709ac2211aad0c1e0ac88092616101ad2ad67",
		},
		{
			"segments": [
				"AmazingFeature",
				"prefabs",
				"yuyan_yuyan",
				"yuyan_prefabs",
				"ccd_BlurAndSharp_amaz",
				"xshader",
				"merge.frag",
			],
			"size": 1127,
			"sha256":
				"e3eb53011bd3b56c654c563a9b50562ca10073acde5111e0730c548400efd66c",
		},
		{
			"segments": [
				"AmazingFeature",
				"prefabs",
				"yuyan_yuyan",
				"yuyan_prefabs",
				"ccd_BlurAndSharp_amaz",
				"xshader",
				"ortonEffectC.frag",
			],
			"size": 2176,
			"sha256":
				"5cc393564bed28310395952b061fda0de304305141efeb9513352d4114c0d1eb",
		},
		{
			"segments": [
				"AmazingFeature",
				"prefabs",
				"yuyan_yuyan",
				"yuyan_prefabs",
				"fish_eye_yuyan",
				"xshader",
				"Filter.frag",
			],
			"size": 2211,
			"sha256":
				"0c511dc6c09a65b4786455e285c6133338c381aa676ff11f40333c64f02f716b",
		},
		{
			"segments": [
				"AmazingFeature",
				"prefabs",
				"yuyan_yuyan",
				"yuyan_prefabs",
				"fish_eye_yuyan",
				"xshader",
				"P0.frag",
			],
			"size": 2065,
			"sha256":
				"a5f388c92d2ea12f7e09ae4f306bb810763afe00807f46aef3210a5fc9a195e7",
		},
		{
			"segments": [
				"AmazingFeature",
				"prefabs",
				"yuyan_yuyan",
				"yuyan_prefabs",
				"fish_eye_yuyan",
				"xshader",
				"P1.frag",
			],
			"size": 1723,
			"sha256":
				"1246893f30d08c3c7cccb084b8b05163e8812d39ecf9974471e99e8d076227e6",
		},
		{
			"segments": [
				"AmazingFeature",
				"prefabs",
				"yuyan_yuyan",
				"yuyan_prefabs",
				"fish_eye_yuyan",
				"xshader",
				"P3.frag",
			],
			"size": 1661,
			"sha256":
				"a4f5d5900779819faea2ff336bf43f4dc7f59d8c3b67827d17c95d5ef55cfe1d",
		},
		{
			"segments": [
				"AmazingFeature",
				"prefabs",
				"yuyan_yuyan",
				"yuyan_prefabs",
				"fish_eye_yuyan",
				"xshader",
				"P4.frag",
			],
			"size": 2251,
			"sha256":
				"03e2cce9c37c71860ec281c8dfa1a45553652e580bdcb084b8f076940738dd24",
		},
		{
			"segments": [
				"AmazingFeature",
				"prefabs",
				"yuyan_yuyan",
				"yuyan_prefabs",
				"fish_eye_yuyan",
				"xshader",
				"pass2.frag",
			],
			"size": 2289,
			"sha256":
				"39f199fff8fc39aab827979333a815507a440d23b48ffd395286f5ab941fc47e",
		},
		{
			"segments": [
				"AmazingFeature",
				"prefabs",
				"yuyan_yuyan",
				"yuyan_prefabs",
				"fish_eye_yuyan",
				"xshader",
				"pass3.frag",
			],
			"size": 1852,
			"sha256":
				"ade3a8447384b7ecd2fb8cc0881a3b3dd37c2610f2ea6babac98ba89c43ef301",
		},
		{
			"segments": [
				"AmazingFeature",
				"prefabs",
				"yuyan_yuyan",
				"yuyan_prefabs",
				"fish_eye_yuyan",
				"xshader",
				"pass4.frag",
			],
			"size": 1905,
			"sha256":
				"2a3faeedfce3b078c4cab8253a39b76e68fb0234ae94aff25fe03978371faeae",
		},
		{
			"segments": [
				"AmazingFeature",
				"prefabs",
				"yuyan_yuyan",
				"yuyan_prefabs",
				"fish_eye_yuyan",
				"xshader",
				"pass5.frag",
			],
			"size": 2093,
			"sha256":
				"e3635a437a6a11100244e99c90ba96dd2c3f0f69d707a4d505147056d97cdd3b",
		},
		{
			"segments": [
				"AmazingFeature",
				"prefabs",
				"yuyan_yuyan",
				"yuyan_prefabs",
				"fish_eye_yuyan",
				"xshader",
				"pass6.frag",
			],
			"size": 2139,
			"sha256":
				"e28c53e444057270517b2c76678249a2d21c6697a092f3acdb6472be347277b2",
		},
		{
			"segments": [
				"AmazingFeature",
				"prefabs",
				"yuyan_yuyan",
				"yuyan_prefabs",
				"fish_eye_yuyan",
				"xshader",
				"pass7.frag",
			],
			"size": 3932,
			"sha256":
				"f5a4faf13962d872fa25674c15e6cdc50e4c4f8193030640202773e59b1337bd",
		},
		{
			"segments": ["AmazingFeature", "xshader", "gles2_anlrol.frag"],
			"size": 1065,
			"sha256":
				"50bd90a7846d689bad33e68f5d51fb39bdcee5c997c12808f227739c50545c41",
		},
		{
			"segments": [
				"AmazingFeature",
				"prefabs",
				"kira_AmazingFeature",
				"xshader",
				"quad1.vert",
			],
			"size": 3012,
			"sha256":
				"22c39613eccb1430098531ab1bb72cbf96e72ed860f800485a987ee913ae93b6",
		},
		{
			"segments": [
				"AmazingFeature",
				"prefabs",
				"yuyan_yuyan",
				"yuyan_prefabs",
				"ccd_BlurAndSharp_amaz",
				"xshader",
				"findEdge.vert",
			],
			"size": 843,
			"sha256":
				"dbe2b21a92aba7e35dceb5c1dffe4ff19c3ae887c593d783824869460dd22cac",
		},
		{
			"segments": [
				"AmazingFeature",
				"prefabs",
				"yuyan_yuyan",
				"yuyan_prefabs",
				"ccd_BlurAndSharp_amaz",
				"xshader",
				"gaussBlur.vert",
			],
			"size": 1075,
			"sha256":
				"0496ea8d1bf0fc931c55edfdd8b1865ef88ca82a654bf35da71f38dc7a1bd89f",
		},
		{
			"segments": [
				"AmazingFeature",
				"prefabs",
				"yuyan_yuyan",
				"yuyan_prefabs",
				"fish_eye_yuyan",
				"xshader",
				"pass7.vert",
			],
			"size": 1341,
			"sha256":
				"10099be5d80677b1651f7e163b48cc317f3d716908fb85c09fa00ea587436dec",
		},
	],
	"images": [
		{
			"segments": [
				"AmazingFeature",
				"prefabs",
				"kira_AmazingFeature",
				"image",
				"mask.png",
			],
			"size": 2944,
			"sha256":
				"d112f641576ee4f9860eabebe6d3aca9da4658e906e9c201bd351980ca733e68",
			"width": 50,
			"height": 50,
		},
		{
			"segments": [
				"AmazingFeature",
				"prefabs",
				"kira_AmazingFeature",
				"image",
				"filter.png",
			],
			"size": 295635,
			"sha256":
				"c2297989276c39cfb74ae92e8f49bff496663e13961448269889add41af5c573",
			"width": 512,
			"height": 512,
		},
		{
			"segments": [
				"AmazingFeature",
				"prefabs",
				"kira_AmazingFeature",
				"image",
				"kira-2.png",
			],
			"size": 99544,
			"sha256":
				"2294fb634601382f52f2ce9ef21f8aea8a1f627e705edea15306385a1d056684",
			"width": 1000,
			"height": 976,
		},
		{
			"segments": [
				"AmazingFeature",
				"prefabs",
				"kira_AmazingFeature",
				"image",
				"T_Random128x64.png",
			],
			"size": 34227,
			"sha256":
				"901ef7d544c24cb3d99eb0c134f12896d839cf85bb437ed7e9378326ce099f38",
			"width": 128,
			"height": 64,
		},
		{
			"segments": [
				"AmazingFeature",
				"prefabs",
				"kira_AmazingFeature",
				"image",
				"sucaiAll.png",
			],
			"size": 60414,
			"sha256":
				"bfb88c2903c1b3f9c615298edfbf03b0e0169bf94b5018c0f8f254190c8fd7b5",
			"width": 720,
			"height": 720,
		},
		{
			"segments": [
				"AmazingFeature",
				"prefabs",
				"yuyan_yuyan",
				"yuyan_prefabs",
				"fish_eye_yuyan",
				"image",
				"newfilter.png",
			],
			"size": 246237,
			"sha256":
				"b1f3393ea259f2a21679eacb2bd0dc6abb6e7d4b1db2fc6cf5e11ee38c9bb93b",
			"width": 512,
			"height": 512,
		},
		{
			"segments": [
				"AmazingFeature",
				"prefabs",
				"yuyan_yuyan",
				"image",
				"addMask.png",
			],
			"size": 52747,
			"sha256":
				"9db229b927fabe765a969d731b6b13d05620126a3e04a1f7e5a93c343d419aff",
			"width": 800,
			"height": 800,
		},
		{
			"segments": [
				"AmazingFeature",
				"prefabs",
				"yuyan_yuyan",
				"image",
				"normalSucai.png",
			],
			"size": 68926,
			"sha256":
				"67c66df55394b957341c69d305e27c08c065858e7ab59877a41a2971a35eba7f",
			"width": 800,
			"height": 800,
		},
		{
			"segments": [
				"AmazingFeature",
				"prefabs",
				"yuyan_yuyan",
				"image",
				"screenSucai.png",
			],
			"size": 779656,
			"sha256":
				"36facfa98907d421b529c4164abaf56a36efd5473feb34b1b0d97172cba2fcd4",
			"width": 1024,
			"height": 1024,
		},
		{
			"segments": [
				"AmazingFeature",
				"prefabs",
				"yuyan_yuyan",
				"image",
				"noise.png",
			],
			"size": 242369,
			"sha256":
				"1bf2f848729174b5148288ba6885297c55c21313a967726fdd88630dbf7c5163",
			"width": 720,
			"height": 958,
		},
		{
			"segments": [
				"AmazingFeature",
				"prefabs",
				"yuyan_yuyan",
				"image",
				"mask.png",
			],
			"size": 742,
			"sha256":
				"33e7f3e7bbbb1ef914eba7c43e8b9c5b55e46005c40dbdaa225019f96d24e701",
			"width": 50,
			"height": 50,
		},
	],
	"streams": [],
};
