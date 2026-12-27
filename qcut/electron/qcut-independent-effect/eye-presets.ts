import { ELECTRIC_EYES } from "./eye-electric-presets.js";
import { LASER_EYES } from "./eye-laser-presets.js";
import type { EyeProfile } from "./eye-material.js";
export const EYE_PROFILES: readonly EyeProfile[] = [
	...LASER_EYES,
	...ELECTRIC_EYES,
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
	{
		"family": "face-prop",
		"kind": "face-eyes",
		"effectId": "7399499019464035624",
		"name": "闪电眼",
		"resourceId": "7106763566262260231",
		"packageHash": "ca205e49b52b402028987ca27ef75984",
		"category": "34205",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_color",
		"defaultValue": 0.25,
		"secondarySlider": "effects_adjust_luminance",
		"secondaryDefault": 0.25,
		"extraControls": [
			{
				"key": "effects_adjust_filter",
				"defaultValue": 1,
			},
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 0.8,
			},
			{
				"key": "effects_adjust_range",
				"defaultValue": 0.85,
			},
		],
		"streams": [
			{
				"fps": 18,
				"strips": [
					{
						"directory": "AmazingFeature/seq/DA-L",
						"prefix": "DA-L_",
						"digits": 3,
						"width": 350,
						"height": 350,
						"frames": 48,
						"size": 1252210,
						"sha256":
							"fa0f668489779740853b695967d06055eeea16ca286e33e1b380947a47e4f6a5",
					},
				],
				"paletteAlpha": true,
			},
			{
				"fps": 18,
				"strips": [
					{
						"directory": "AmazingFeature/seq/DA-R",
						"prefix": "DA-R_",
						"digits": 3,
						"width": 350,
						"height": 350,
						"frames": 48,
						"size": 1188042,
						"sha256":
							"928d0b6c6bb7395d09429344a29c10f44ad7629b336424aa2d41e8e001ccc955",
					},
				],
				"paletteAlpha": true,
			},
			{
				"fps": 18,
				"strips": [
					{
						"directory": "AmazingFeature/seq/XIAO-L",
						"prefix": "XIAO-L_",
						"digits": 3,
						"width": 350,
						"height": 350,
						"frames": 48,
						"size": 1245461,
						"sha256":
							"19274069076e01bb915cf4eed6cccc354944e7355b82867d16e6227d339a712e",
					},
				],
				"paletteAlpha": true,
			},
			{
				"fps": 18,
				"strips": [
					{
						"directory": "AmazingFeature/seq/XIAO-R",
						"prefix": "XIAO-R_",
						"digits": 3,
						"width": 350,
						"height": 350,
						"frames": 48,
						"size": 1165085,
						"sha256":
							"16123868040707bc983c128f334ab56e6216b96217319c54d9c127a0e30561d3",
					},
				],
				"paletteAlpha": true,
			},
		],
		"layout": "flash",
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 8880,
			"sha256":
				"46618105c66f79e5f12fe111ceee8636b4cd391a15fa24eb7e9a10c4962f9a6c",
		},
		"mesh": {
			"segments": ["AmazingFeature", "mesh", "eye_part_faceu2992_mesh.mesh"],
			"size": 35241,
			"sha256":
				"b10d44b11971d358f7a24277777b6a9d9c68795d92dd90b72dda9d9c1d9d1058",
		},
		"images": [
			{
				"segments": ["AmazingFeature", "image", "c1.png"],
				"size": 11464,
				"sha256":
					"e58c254ad06a713137a5e7d9241bf1c99b1300d9894471338c2036a3ad17271c",
				"width": 684,
				"height": 350,
			},
			{
				"segments": ["AmazingFeature", "image", "col2.png"],
				"size": 322,
				"sha256":
					"46afe6179638b8f709b276ec9f6ffabb2f6f028c2677ae2d1fb33180e2b5a28e",
				"width": 180,
				"height": 1,
			},
			{
				"segments": ["AmazingFeature", "image", "newFilter.png"],
				"size": 247943,
				"sha256":
					"bf07eb3e12b8b1bf96b1708aef8bc959b66a47233c8e8e8bc4895324a5f37b91",
				"width": 512,
				"height": 512,
			},
		],
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"01585e5555bec6d9b65618a476ef0f30",
					"shaderGLES",
					"8234ccb308d9b989b87de2d9f6b98beb.frag",
				],
				"size": 243,
				"sha256":
					"1daa75c007305b9dd9142067d6d97db6c694d69367b6c8d672c96778eb64ba26",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"295f83ec0f0792ebfd3ed2818617255e",
					"shaderGLES",
					"64bdf0f0e2fcfa622376f61414d806d8.frag",
				],
				"size": 1386,
				"sha256":
					"61461933f0d82eee72b5a4858c461c7e061c258954f68b3372b1eb0dcdfbdb32",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"3ebac0036991cae3d002b3d1d70fe51c",
					"shaderGLES",
					"6d670b80313ef7af3f64928a81d00e47.frag",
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
					"4cd736017bb41adad13b0fc3cc05ec7a",
					"shaderGLES",
					"71d7f05ba0abb20737ba6e279b2f931b.frag",
				],
				"size": 1329,
				"sha256":
					"9be7acbe7647371b83ea9c8897e7971a9451a897c2483e05fbbe60748c825144",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"54c0aea69bceae2cb859d1bbf5f5aeb4",
					"shaderGLES",
					"a6831bb42c0175db2dfe19e8fd4bf158.frag",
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
					"d079bba214a7423f5a098355cabf8d02",
					"shaderGLES",
					"a7fef9dd511db0cea4806c8a81e21fc4.frag",
				],
				"size": 2180,
				"sha256":
					"dca1f053121239c9aefeaf5c9728d1704b6b84c28c0fc46d822558f5d71ef5c3",
			},
		],
	},
];
