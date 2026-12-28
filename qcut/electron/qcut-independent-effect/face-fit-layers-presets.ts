import type { FittedLayersProfile } from "./face-fit-layers.js";
export const FITTED_LAYERS: readonly FittedLayersProfile[] = [
	{
		"family": "face-prop",
		"kind": "face-fit-layers",
		"layout": "love",
		"effectId": "7399498251897982223",
		"resourceId": "7058892012358996510",
		"name": "Love u",
		"packageHash": "710957e3c8aec59eb1f6e5e3f4c04f03",
		"category": "34205",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_filter",
		"defaultValue": 0.8,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0.8,
		"extraControls": [
			{
				"key": "effects_adjust_color",
				"defaultValue": 0.3,
			},
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 0.8,
			},
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 6668,
			"sha256":
				"2151ec598402a9a45ca6120d89c727209f1f2be694a26bc7e60d6971f38ba1b5",
		},
		"mesh": {
			"segments": ["AmazingFeature", "mesh", "Mesh1200wan.mesh"],
			"size": 83630,
			"sha256":
				"72f5e1b0204a1f836b7b58938ea20cab9317a7610b4b01c955e421016f44b156",
		},
		"scene": {
			"segments": ["AmazingFeature", "main.scene"],
			"size": 12868,
			"sha256":
				"b75a97259ce7e7b27d21050d39d2c7dea77ea8e49d5cd56c4b233b5e0bf73f44",
		},
		"images": [
			{
				"segments": ["AmazingFeature", "image", "makeup2_mut.png"],
				"size": 211129,
				"sha256":
					"5cda3405cfc41d2685e183bdbb6b54c433ff38bd380bae72b8399d0282ded49c",
				"width": 1280,
				"height": 1280,
			},
			{
				"segments": ["AmazingFeature", "image", "makeup1.png"],
				"size": 15796,
				"sha256":
					"763a2daedd1ff930e02db0ad694ad4407a73a7499c93915eda93cbbee4989800",
				"width": 1280,
				"height": 1280,
			},
			{
				"segments": ["AmazingFeature", "image", "ccc.png"],
				"size": 247,
				"sha256":
					"9cd6ccaef88121b8838f79d5e327741d55ed9ba8398aa59bcf19fba0f53fd842",
				"width": 300,
				"height": 1,
			},
			{
				"segments": ["AmazingFeature", "image", "heart_onface_screen.png"],
				"size": 35279,
				"sha256":
					"ed8305d205c04d6beb38ba004996432562e8c07f4143b3f21da4ef86b2942a1e",
				"width": 512,
				"height": 512,
			},
			{
				"segments": ["AmazingFeature", "image", "filter.png"],
				"size": 296799,
				"sha256":
					"7f90a9e34253f0de137b2616b9996ec8747d6ba704bace42082ea0a7d3c17c13",
				"width": 512,
				"height": 512,
			},
		],
		"streams": [
			{
				"fps": 16,
				"paletteAlpha": true,
				"strips": [
					{
						"directory": "AmazingFeature/seq/final_heart_2",
						"prefix": "final_heart_",
						"digits": 3,
						"frames": 64,
						"width": 512,
						"height": 512,
						"size": 489205,
						"sha256":
							"fcbdcff56760f811eed4922538ecebe3558a84f0b165d1507cccc6752c2a3fa8",
					},
				],
			},
			{
				"fps": 16,
				"paletteAlpha": true,
				"strips": [
					{
						"directory": "AmazingFeature/seq/seq_kira",
						"prefix": "seq_kira_",
						"digits": 3,
						"frames": 25,
						"width": 512,
						"height": 512,
						"size": 82931,
						"sha256":
							"b6cffa8b3b52b6de1e0eb70caf1e2fb8cef22b64232b83ec467e2cc306ff2874",
					},
				],
			},
		],
		"filter": {
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"66a125ebeeeb113de9ef03c78d23d3f2",
				"shaderGLES",
				"37e647f36bfb25ecbe6bbe72b165c350.frag",
			],
			"size": 1299,
			"sha256":
				"e68806e7fa5cb330087b8fb74cf7f40ce7c13453f9f85fd61d486022097ddd3f",
		},
	},
];
