import type { MaskProfile } from "./face-mask.js";
export const KIRA_GOLD: MaskProfile = {
	"family": "face-prop",
	"kind": "face-mask",
	"effectId": "7399495567782481192",
	"name": "金边碎闪",
	"resourceId": "7161685383736988191",
	"packageHash": "777f6152f5b944918f20f487c148b750",
	"category": "7731",
	"vip": true,
	"defaultDurationMs": 3000,
	"requiresMatte": false,
	"slider": "effects_adjust_intensity",
	"defaultValue": 0.5,
	"secondarySlider": "effects_adjust_range",
	"secondaryDefault": 0.85,
	"extraControls": [
		{
			"key": "effects_adjust_filter",
			"defaultValue": 0.7,
		},
		{
			"key": "effects_adjust_size",
			"defaultValue": 0.6,
		},
		{
			"key": "effects_adjust_number",
			"defaultValue": 0.5,
		},
		{
			"key": "effects_adjust_texture",
			"defaultValue": 0.3,
		},
		{
			"key": "effects_adjust_color",
			"defaultValue": 0.32,
		},
	],
	"layout": "kira-gold",
	"mesh": {
		"segments": ["AmazingFeature_kira", "mesh", "mask_faceuv22994_mesh.mesh"],
		"size": 45320,
		"sha256":
			"6468301d29df19a4c3aede7cfba320b4b6165f87a4813cc6053e57c46a7658f9",
	},
	"scripts": [
		{
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 3971,
			"sha256":
				"caa4c6174885cb17cb3e1faebab25181f07c3e2c29cc1e7cdd9a8a27c5031a8b",
		},
		{
			"segments": ["AmazingFeature_filter", "lua", "SeekModeScript.lua"],
			"size": 3177,
			"sha256":
				"8ad1082be7ca09be867a855ef615cc4d1c7b7893a4b024e55b4ce76bcbb8f11d",
		},
		{
			"segments": ["AmazingFeature_light", "lua", "SeekModeScript.lua"],
			"size": 5590,
			"sha256":
				"1cf65eedd22f5c51f44ee9ca663d34c3566ad46636fa4412d854d4c935459d7b",
		},
		{
			"segments": ["AmazingFeature_kira", "lua", "SeekModeScript.lua"],
			"size": 11545,
			"sha256":
				"8ed954ba3daf33bc8d47309babf315197c157957b2d7adcaafc8e0f05b467120",
		},
	],
	"shaders": [
		{
			"segments": ["AmazingFeature_kira", "xshader", "gles2_anlrol.frag"],
			"size": 1065,
			"sha256":
				"50bd90a7846d689bad33e68f5d51fb39bdcee5c997c12808f227739c50545c41",
		},
		{
			"segments": ["AmazingFeature_filter", "xshader", "filter.frag"],
			"size": 1745,
			"sha256":
				"aaf38966d320d873eab1826e2c27e9fd24c9005e3ba85424af2a1f52d5824795",
		},
		{
			"segments": ["AmazingFeature_light", "xshader", "gles2_bwvrpg.frag"],
			"size": 1065,
			"sha256":
				"50bd90a7846d689bad33e68f5d51fb39bdcee5c997c12808f227739c50545c41",
		},
		{
			"segments": ["AmazingFeature_light", "xshader", "findEdge.frag"],
			"size": 1450,
			"sha256":
				"4ae774469da0cbc97d20054cb3c86698623934b02e907150364336524c6f31de",
		},
		{
			"segments": ["AmazingFeature_light", "xshader", "findEdge.vert"],
			"size": 843,
			"sha256":
				"dbe2b21a92aba7e35dceb5c1dffe4ff19c3ae887c593d783824869460dd22cac",
		},
		{
			"segments": ["AmazingFeature_light", "xshader", "gaussBlur.frag"],
			"size": 707,
			"sha256":
				"26b78d8f54b274d6e2f73aa46bc709ac2211aad0c1e0ac88092616101ad2ad67",
		},
		{
			"segments": ["AmazingFeature_light", "xshader", "gaussBlur.vert"],
			"size": 1075,
			"sha256":
				"0496ea8d1bf0fc931c55edfdd8b1865ef88ca82a654bf35da71f38dc7a1bd89f",
		},
		{
			"segments": ["AmazingFeature_light", "xshader", "merge.frag"],
			"size": 1332,
			"sha256":
				"611b1d12d31e067b465968c3a923ee5b497c30d5881d63e784542098a216b833",
		},
		{
			"segments": ["AmazingFeature_kira", "xshader", "pass6.frag"],
			"size": 1369,
			"sha256":
				"6d4c556ddbee840150c457bebff6b5da947b234a855c027d3de9a78db217e5ab",
		},
		{
			"segments": ["AmazingFeature_kira", "xshader", "quad1.vert"],
			"size": 1009,
			"sha256":
				"e1aa23c8373e38e415818699479ec4889ceddf7890930098500a6487f76eaff4",
		},
		{
			"segments": ["AmazingFeature_kira", "xshader", "quad1.frag"],
			"size": 3166,
			"sha256":
				"aa4d6d0b04019a5f4aae0c0b6a4d5d7a9f78da0eac3f8e2624d971b238b3dc58",
		},
		{
			"segments": ["AmazingFeature_kira", "xshader", "blend.frag"],
			"size": 317,
			"sha256":
				"3c0ea020f75db8a807dec96bffd4c3f545588dcd084c9e4debf3cec4d57d7a3a",
		},
		{
			"segments": ["AmazingFeature_kira", "xshader", "pass12.frag"],
			"size": 1084,
			"sha256":
				"9707ad540406ec3b740dd2dbcf47f389d5b342220ce3e5e1d7cd9ec11d05db57",
		},
		{
			"segments": ["AmazingFeature", "xshader", "blend.frag"],
			"size": 6944,
			"sha256":
				"c6e159daed4b486b84e4cbaf4c5ea5168a6d61ea2c7574c4f50fa9362bd75380",
		},
		{
			"segments": ["AmazingFeature", "xshader", "blend.vert"],
			"size": 895,
			"sha256":
				"ea7c73afd297fb9776d743a376d9ff17fdc8473e4481f45f5ac5bb1c2367194e",
		},
	],
	"images": [
		{
			"segments": ["AmazingFeature_kira", "image", "face_mask.png"],
			"size": 23403,
			"sha256":
				"68459850c9e8e885a3459a78735cd2d26c226e438329d28d02802f0d37a71e43",
			"width": 500,
			"height": 500,
		},
		{
			"segments": ["AmazingFeature_filter", "image", "filter.png"],
			"size": 2095,
			"sha256":
				"c7e00507981bc06c2dded864c622fbadaae8e189cb64055c08606f2ce0cc4771",
			"width": 512,
			"height": 512,
		},
		{
			"segments": ["AmazingFeature_light", "image", "eye_mask.png"],
			"size": 22599,
			"sha256":
				"020ce638e2e8534cc502ee4d15b5083529834ad404b61019ceeba13a1c3b8f09",
			"width": 512,
			"height": 256,
		},
		{
			"segments": ["AmazingFeature_kira", "image", "filter.png"],
			"size": 333994,
			"sha256":
				"bd8949c238678752d26aef6405595b306f7dca1f1bc469c662793cb8930b1fae",
			"width": 512,
			"height": 512,
		},
		{
			"segments": ["AmazingFeature_kira", "image", "kira-3.png"],
			"size": 9603,
			"sha256":
				"c98b0b796a0bc730ed07c390e994dc5bcc4d9b6c9e28c9fab83b0917263d706d",
			"width": 500,
			"height": 500,
		},
		{
			"segments": ["AmazingFeature_kira", "image", "kira-0.png"],
			"size": 7600,
			"sha256":
				"43eb2f5fe35bc78f1fe2f9772b7336171cde588a6a5f02e918ca260b6ea60c83",
			"width": 500,
			"height": 500,
		},
	],
	"streams": [
		{
			"fps": 16,
			"strips": [
				{
					"directory": "AmazingFeature/seq/huangbian",
					"prefix": "huangbian_",
					"startIndex": 1,
					"frames": 10,
					"digits": 1,
					"size": 1232936,
					"sha256":
						"42167f2023ce5d0e812c6133af2d7b648bba4b81442c9069148a5232d9abdc65",
					"width": 500,
					"height": 281,
				},
			],
		},
	],
};
