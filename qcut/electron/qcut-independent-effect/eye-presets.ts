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
	{
		"family": "face-prop",
		"kind": "face-eyes",
		"effectId": "7399498675753356544",
		"name": "爱心眼",
		"resourceId": "7104647986176594463",
		"packageHash": "342b26875eb3eb18923e683a0e53049b",
		"category": "34205",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_color",
		"defaultValue": 0.15,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0.2,
		"extraControls": [
			{
				"key": "effects_adjust_range",
				"defaultValue": 0.05,
			},
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.3,
			},
			{
				"key": "effects_adjust_filter",
				"defaultValue": 0.7,
			},
		],
		"streams": [
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/seq/xin1",
						"prefix": "xin1_",
						"digits": 3,
						"width": 156,
						"height": 154,
						"frames": 7,
						"size": 21147,
						"sha256":
							"51909269acf8bb7fa5f7920df55a2f20c5e5942da19f7955221849f9d969a522",
					},
				],
				"rgbaAlpha": true,
			},
		],
		"layout": "hearts",
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 6013,
			"sha256":
				"b5c0569ff642cdc948c64485ba6e7bb367c3d3dabcfadce59924ecf0d7575ed4",
		},
		"images": [
			{
				"segments": ["AmazingFeature", "image", "filter.png"],
				"size": 247943,
				"sha256":
					"bf07eb3e12b8b1bf96b1708aef8bc959b66a47233c8e8e8bc4895324a5f37b91",
				"width": 512,
				"height": 512,
			},
			{
				"segments": ["AmazingFeature", "image", "col1.png"],
				"size": 276,
				"sha256":
					"bdf4719af79fc7c5445395d61b85314379d341817547acea4a8dd05721e55576",
				"width": 300,
				"height": 1,
			},
			{
				"segments": ["AmazingFeature", "image", "col2.png"],
				"size": 287,
				"sha256":
					"b8e5f88a48a5704bf2aef81a72593eef2e0c144623c0608f8ddc349f562ead5a",
				"width": 300,
				"height": 1,
			},
		],
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"4efe762da41563eaeeca3fb80263d879",
					"shaderGLES",
					"0684c0e0a94724f6583acf83e77ed96a.frag",
				],
				"size": 2279,
				"sha256":
					"4cf4c4af2eddbfe0881a4b6c77e84b9a33c4bb0476e8c520b74d9d7044fb0222",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"aa5b07140353e5a01059356d11abdcb6",
					"shaderGLES",
					"fceaffe89911b8c26f22d601d814e132.frag",
				],
				"size": 1554,
				"sha256":
					"4dc406a5dbc1a134b248e9fa770452852060f59072beddd1b2b0622800aca987",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"aae02957f09e1d81342fba3b9af3e680",
					"shaderGLES",
					"9fd011ba4d829a81d6f657be92a0f2f4.frag",
				],
				"size": 176,
				"sha256":
					"c5af371691452c62bb94328011ad2cd09e36ba7182ac15f1bf5a182acee7f30d",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"eb16c1c89535fcc504cb80bddf67be3e",
					"shaderGLES",
					"847f7e3a5282da9630909f62eda6b130.frag",
				],
				"size": 1072,
				"sha256":
					"479e40e31e38dab858f26a03684e94428080a1e6795ba7fc9d7b29c6b0dfa8dd",
			},
		],
	},
];
