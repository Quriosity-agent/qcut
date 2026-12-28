import type { MaskProfile } from "./face-mask.js";
export const KIRA_BUBBLE: MaskProfile = {
	"family": "face-prop",
	"kind": "face-mask",
	"effectId": "7399497333844610338",
	"name": "泡泡光斑",
	"resourceId": "7320155012036825610",
	"packageHash": "7d2e8d825128d0f7d12dd4877e7190cb",
	"category": "15502",
	"vip": true,
	"defaultDurationMs": 3000,
	"requiresMatte": false,
	"slider": "effects_adjust_size",
	"defaultValue": 0.6,
	"secondarySlider": "effects_adjust_number",
	"secondaryDefault": 0.25,
	"extraControls": [
		{
			"key": "effects_adjust_speed",
			"defaultValue": 0.3,
		},
		{
			"key": "effects_adjust_intensity",
			"defaultValue": 1,
		},
		{
			"key": "effects_adjust_rotate",
			"defaultValue": 0.5,
		},
		{
			"key": "effects_adjust_color",
			"defaultValue": 0.1,
		},
		{
			"key": "effects_adjust_filter",
			"defaultValue": 0.5,
		},
		{
			"key": "effects_adjust_blur",
			"defaultValue": 0.3,
		},
		{
			"key": "effects_adjust_soft",
			"defaultValue": 0.3,
		},
	],
	"layout": "bubble-grid",
	"mesh": {
		"segments": ["AmazingFeature", "mesh", "mask_faceuv22994_mesh.mesh"],
		"size": 45481,
		"sha256":
			"b994b7d4e4f7d7347ed6d3bb7ac1bab9dfe430ab90cad2c44a46cf3364d5cf76",
	},
	"scripts": [
		{
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 12645,
			"sha256":
				"71611897a4c4f7647f9e3b2c145b91ae6a1124db37ed58dc72dd0d648b70415d",
		},
		{
			"segments": ["blur", "lua", "SeekModeScript.lua"],
			"size": 2128,
			"sha256":
				"d28ed554616053be5c38b52531766c0cc0cce34963c7ff6227b48a2380784948",
		},
		{
			"segments": ["ccd_noise", "lua", "SeekModeScript.lua"],
			"size": 6127,
			"sha256":
				"f4fe7550e78bd0f16c5f588745fde701fb8f8bd9715a3d052190fa8f28a2b3d9",
		},
	],
	"shaders": [
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"0c00ee76fd40f72aea7f8fdb95404b4e",
				"shaderGLES",
				"ecc7b5c749db77c642330d763bc6a34d.frag",
			],
			"size": 7902,
			"sha256":
				"dbede43d54754b142af1f958ac6629f70a75c9d7ac8c2f7924171c6edbc3d133",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"2809591588c9a078b10eec05e1e3fbe3",
				"shaderGLES",
				"269fe3cfb828f9810a17163ad8d41352.frag",
			],
			"size": 1054,
			"sha256":
				"f0792a737c07934335f823fa169d4b206cae97c71e4fc542593ef51be1790057",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"5a83bb776c817ac192c75ebf178bab7e",
				"shaderGLES",
				"076801d0cbe5e4822652ca71c7ce08c6.frag",
			],
			"size": 13617,
			"sha256":
				"7801c5ada069afb8a26a5dd16c8ee8c083f020ed88ba8a6c9b3f9984a7986747",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"a1fe541dd9517b9553aeefb63a8f0319",
				"shaderGLES",
				"71dafa5995b8e7e1973834fb4bdc3a2b.frag",
			],
			"size": 778,
			"sha256":
				"7a80882895eb25b52636cd402181a37e5878b7c533c5a4f9222853b17ab87ff2",
		},
		{
			"segments": [
				"blur",
				"Library",
				"ShaderData",
				"049e058d260309ea71233fd06a2515bb",
				"shaderGLES",
				"3b0fe2fd8ebc1bda282a5d0d2ddc5df7.frag",
			],
			"size": 243,
			"sha256":
				"1daa75c007305b9dd9142067d6d97db6c694d69367b6c8d672c96778eb64ba26",
		},
		{
			"segments": [
				"blur",
				"Library",
				"ShaderData",
				"632a6b5c7652ee0e408122c757870c35",
				"shaderGLES",
				"499e79eeeff8bf0cc016f2ebc06b13f9.frag",
			],
			"size": 2273,
			"sha256":
				"f1f82ef545367a36ae9009b9819616dd1679de1b33ec9595936061f6edcb5786",
		},
		{
			"segments": [
				"blur",
				"Library",
				"ShaderData",
				"652de13f6453471d82eef4ae7c499650",
				"shaderGLES",
				"c1340961411c7c7e98618dc79802a96f.frag",
			],
			"size": 1776,
			"sha256":
				"89cec3df785f1651ea228ef411dac48337ec2115092fbbf68e7ddcbc0c7bd344",
		},
		{
			"segments": [
				"ccd_noise",
				"Library",
				"ShaderData",
				"588f5d07e7cce048913d45553d3ec66a",
				"shaderGLES",
				"57c051a41ed7979c4e372aa25405457c.frag",
			],
			"size": 2797,
			"sha256":
				"54791b430c343063e128356ec98503d3992f30079dd09051d9593463bdc2d3dd",
		},
		{
			"segments": [
				"ccd_noise",
				"Library",
				"ShaderData",
				"65ae93d383bade6d0923c027309e66a0",
				"shaderGLES",
				"95a1e3ccd05b33a84ca47ba5bfed06ee.frag",
			],
			"size": 707,
			"sha256":
				"26b78d8f54b274d6e2f73aa46bc709ac2211aad0c1e0ac88092616101ad2ad67",
		},
		{
			"segments": [
				"ccd_noise",
				"Library",
				"ShaderData",
				"949d9008c0125dac717faa4025669767",
				"shaderGLES",
				"691218313cdc17f751f1861defe92253.frag",
			],
			"size": 1450,
			"sha256":
				"4ae774469da0cbc97d20054cb3c86698623934b02e907150364336524c6f31de",
		},
		{
			"segments": [
				"ccd_noise",
				"Library",
				"ShaderData",
				"fbe5c561cf0bd454d1c4e12e5c2a78e0",
				"shaderGLES",
				"ac66effd945646fbde6a5c63aa65d3dd.frag",
			],
			"size": 1127,
			"sha256":
				"e3eb53011bd3b56c654c563a9b50562ca10073acde5111e0730c548400efd66c",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"0c00ee76fd40f72aea7f8fdb95404b4e",
				"shaderGLES",
				"ecc7b5c749db77c642330d763bc6a34d.vert",
			],
			"size": 1958,
			"sha256":
				"967e1353ed830d387f5acf7bdd66a2929c01c735f2c0a59ff3e5f2118bdbb9c4",
		},
		{
			"segments": [
				"ccd_noise",
				"Library",
				"ShaderData",
				"65ae93d383bade6d0923c027309e66a0",
				"shaderGLES",
				"95a1e3ccd05b33a84ca47ba5bfed06ee.vert",
			],
			"size": 1075,
			"sha256":
				"0496ea8d1bf0fc931c55edfdd8b1865ef88ca82a654bf35da71f38dc7a1bd89f",
		},
		{
			"segments": [
				"ccd_noise",
				"Library",
				"ShaderData",
				"949d9008c0125dac717faa4025669767",
				"shaderGLES",
				"691218313cdc17f751f1861defe92253.vert",
			],
			"size": 843,
			"sha256":
				"dbe2b21a92aba7e35dceb5c1dffe4ff19c3ae887c593d783824869460dd22cac",
		},
	],
	"images": [
		{
			"segments": ["AmazingFeature", "image", "mask.png"],
			"size": 14236,
			"sha256":
				"f18948a5a2513b9ff786153cfadd2a6adfe27237ce90a2d8677ab79da50121c7",
			"width": 300,
			"height": 300,
		},
		{
			"segments": ["AmazingFeature", "image", "kira1.png"],
			"size": 276384,
			"sha256":
				"db350f82c3559e533ebd5a6ca0d2dfc95e010bdaa04efe1473814aa6a34e0ed9",
			"width": 800,
			"height": 800,
		},
		{
			"segments": ["AmazingFeature", "image", "kira2.png"],
			"size": 310848,
			"sha256":
				"49cfcb74592b5b5695e7ef1369a709e3f2e158f6abc76a6a9c8e92f4996f30bb",
			"width": 800,
			"height": 800,
		},
		{
			"segments": ["AmazingFeature", "image", "kira3.png"],
			"size": 190153,
			"sha256":
				"6605ad1bf93cbaf438ddcccb26ede6952407921354b6c95ec666381be99ae307",
			"width": 800,
			"height": 800,
		},
		{
			"segments": ["AmazingFeature", "image", "weilei_filter.png"],
			"size": 216430,
			"sha256":
				"2b50b0cae5eee3e4f622f242dd7de1267cfb3424cfb9b086539245442b454749",
			"width": 512,
			"height": 512,
		},
	],
	"streams": [],
};
