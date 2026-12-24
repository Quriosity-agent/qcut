export const LAYER_PRISM_PRESETS = [
	{
		"family": "seek",
		"kind": "rainbow-strobe",
		"effectId": "7399493661039398159",
		"name": "彩虹闪屏",
		"resourceId": "7343557569589285413",
		"packageHash": "161ac50a842f744a743bdd1c465992be",
		"category": "39547",
		"vip": true,
		"slider": "effects_adjust_background_animation",
		"defaultValue": 1,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0,
		"extraControls": [
			{
				"key": "effects_adjust_blur",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_color",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.33333333333333,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/35eb800e698cdaec435ea00976612dc6/shaderGLES/fd430d08bf07b2f5a1e4794f970a6bff.frag",
			"size": 3351,
			"sha256":
				"fa7e3247ed3faef9abc6a0a0a80b8d9747e6334ae68ade8f3ba34f79fac59127",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/dd60e02f44fb1ae5c4df36677dde4846/shaderGLES/52e14b2c7826dcbb3cd00fb077ef366b.frag",
				"size": 3351,
				"sha256":
					"9a9767111df5ebf7e2294ff46191263211acba225a4e29fbde8cd9c340329445",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/374c2179963787945bda23b1f4c26b04/shaderGLES/1e56868ed4b33cd49d89f49145860830.frag",
				"size": 2960,
				"sha256":
					"c5ee3558822e6a9db2541a2baa98c93e0376fd27f93a11562d4464101d2fd4b5",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/c974c1032090515ffea09ee35159218c/shaderGLES/219bf7aafc665fb0d9e9d252664eece4.frag",
				"size": 2660,
				"sha256":
					"4066af04ee5b155da57ebf7943866f38b16d8cf6e1721a0ea36b7e5566f43a42",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/446b1629112b59954f26d84efe2bdb35/shaderGLES/e579cc239ecfcfc8cb6a1182d94cd992.frag",
				"size": 754,
				"sha256":
					"64c98668cf2be182145ba2a540005661c8372867e3191f0e453107af8de5dbff",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/671ccbd57342d17b7920b3f246e6994e/shaderGLES/48d52d3d749fbf86c136307b43743968.frag",
				"size": 10032,
				"sha256":
					"e26ebcfce6a498fb16cd64b8c8de713db71fc7caf56354058e60965a10a1c785",
			},
		],
		"textures": [],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 4397,
			"sha256":
				"37a44113e467453de305c9dab38de11f89937d44ef4a8db0b653447fc675602e",
		},
		"clips": [
			{
				"file": "AmazingFeature/resource/video/11#VideoSeq.mp4",
				"size": 1781095,
				"sha256":
					"9aee2e49db53a5a094136904cd553a1f22e53c523fc65b2cfd67182ed93ec0b4",
				"width": 700,
				"height": 700,
				"frames": 90,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/169#VideoSeq.mp4",
				"size": 1781092,
				"sha256":
					"2728573c907c5debc5a3a27946a2483ad764bef4789381a5618ab5b06d3b0147",
				"width": 700,
				"height": 394,
				"frames": 90,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/916#VideoSeq.mp4",
				"size": 1781076,
				"sha256":
					"09a1950870ebe54fbdc7d8b71f8fb80dee7ec3c431811d32a6445d4fcb839c5a",
				"width": 394,
				"height": 700,
				"frames": 90,
				"fps": 30.0,
				"packed": false,
			},
		],
	},
] as const;
