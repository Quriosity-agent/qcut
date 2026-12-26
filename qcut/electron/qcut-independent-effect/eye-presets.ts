import type { EyeProfile } from "./eye-material.js";
export const EYE_PROFILES: readonly EyeProfile[] = [
	{
		"family": "face-prop",
		"kind": "face-eyes",
		"effectId": "7399497909428931874",
		"name": "眼神光",
		"resourceId": "7091874262364983815",
		"packageHash": "a58bafeffb81b69d48b8069e9d71adbd",
		"category": "34205",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_intensity",
		"defaultValue": 0.75,
		"secondarySlider": "effects_adjust_range",
		"secondaryDefault": 0.85,
		"extraControls": [
			{
				"key": "effects_adjust_color",
				"defaultValue": 0,
			},
		],
		"layout": "glow",
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 1312,
			"sha256":
				"3373f2aafb75178266b917174ab01aa5e53fe71599af761549c3a3a8e8813a40",
		},
		"mesh": {
			"segments": ["AmazingFeature", "mesh", "eye_part_faceu2992_mesh.mesh"],
			"size": 35241,
			"sha256":
				"53834d7a417ab1ccc0e101fee1dc4720e903b619b99503754cc2126f54aa11c7",
		},
		"images": [
			{
				"segments": ["AmazingFeature", "image", "c1.png"],
				"size": 10878,
				"sha256":
					"5f2d326a0c2104f2d7607ab1dd6e152272a4787ea15898a16e3d3659d0e75add",
				"width": 900,
				"height": 460,
			},
			{
				"segments": ["AmazingFeature", "image", "col2.png"],
				"size": 322,
				"sha256":
					"46afe6179638b8f709b276ec9f6ffabb2f6f028c2677ae2d1fb33180e2b5a28e",
				"width": 180,
				"height": 1,
			},
		],
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"21de35c6ae882572b17b59db27c5f86b",
					"shaderGLES",
					"17cba82bc1e8cc279aa589bf0d8933eb.frag",
				],
				"size": 1072,
				"sha256":
					"479e40e31e38dab858f26a03684e94428080a1e6795ba7fc9d7b29c6b0dfa8dd",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"56fc981e53ddb74a0c736a0f5815893b",
					"shaderGLES",
					"fc907b4d75e0570be9c8acac77ab98bb.frag",
				],
				"size": 780,
				"sha256":
					"57c6b26c66b261620c0cf2b4037f0a81ba8c5a5d3405153eeb5dbd796b9496a1",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"df259ddd091e05f7ea97bda007ffa385",
					"shaderGLES",
					"81829e18d3af6f48c607714309742fa9.frag",
				],
				"size": 2279,
				"sha256":
					"4cf4c4af2eddbfe0881a4b6c77e84b9a33c4bb0476e8c520b74d9d7044fb0222",
			},
		],
		"streams": [],
	},
];
