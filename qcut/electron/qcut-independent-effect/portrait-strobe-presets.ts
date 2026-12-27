export const PORTRAIT_STROBE = [
	{
		"family": "portrait-effect",
		"kind": "portrait-strobe",
		"effectId": "7399497232178875648",
		"name": "闪光灯 III",
		"resourceId": "7145405748715983374",
		"packageHash": "f3f56caae6cc5da2b65b9272e85076f2",
		"category": "5913750",
		"vip": true,
		"defaultDurationMs": 2000,
		"requiresMatte": true,
		"slider": "effects_adjust_intensity",
		"defaultValue": 0.6,
		"secondarySlider": "effects_adjust_filter",
		"secondaryDefault": 0.6,
		"controller": {
			"segments": ["AmazingFeature", "lua", "AETools.lua"],
			"size": 6657,
			"sha256":
				"74fdafee290d4eb67b476813ced0f10b5df920c1d241940ce64a375c05aa07c5",
		},
		"images": [
			{
				"segments": ["AmazingFeature", "image", "filter_bg.png"],
				"size": 197514,
				"sha256":
					"5d225a5007369cd02dd9a40e17cb0f563c1f7f2e62596061ba2f12e8ee94a25f",
				"width": 512,
				"height": 512,
			},
			{
				"segments": ["AmazingFeature", "image", "filter_skin.png"],
				"size": 168045,
				"sha256":
					"016130569c4bf720e0f451385be99d7e868256eff9b6a6192211a9f75e4ae857",
				"width": 512,
				"height": 512,
			},
			{
				"segments": ["AmazingFeature", "image", "filter_bg1.png"],
				"size": 233046,
				"sha256":
					"176dac9d3f3234648dc240ce793de61b0d1fdf5e0ced63eaebe48b586b465947",
				"width": 512,
				"height": 512,
			},
			{
				"segments": ["AmazingFeature", "image", "filter_human1.png"],
				"size": 175437,
				"sha256":
					"fda24e614d84e9114a74cc54e82d335b8ea78b5072ee08a47ba638d36e3c72a9",
				"width": 512,
				"height": 512,
			},
			{
				"segments": ["AmazingFeature", "image", "filter_bg2.png"],
				"size": 221677,
				"sha256":
					"f8d3e32bae6353252590b7a2d3bfa33fa2a7771829893bdf29a54bd2aa7fc1a9",
				"width": 512,
				"height": 512,
			},
			{
				"segments": ["AmazingFeature", "image", "filter_human2.png"],
				"size": 266133,
				"sha256":
					"2b959f2a1e300841a7903c78a417f0c8c4c88c1d0da378857f315598850b4af2",
				"width": 512,
				"height": 512,
			},
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 5466,
			"sha256":
				"15a9bf4e534c63fe6b362a3a6b0e174c2de26cc581c412b69801b44e9962e7eb",
		},
		"shaders": [
			{
				"segments": ["AmazingFeature", "xshader", "passSkinSeg.frag"],
				"size": 1121,
				"sha256":
					"c699e20184c4c70578176f0d59bdb5079f0dcdeaa2e83dc0ebc7d7ba856795db",
			},
			{
				"segments": ["AmazingFeature", "xshader", "passFilter.frag"],
				"size": 1130,
				"sha256":
					"039635d34ffbd2a65e4a169534f79c718de0f47d3d644e033663c1a31af87798",
			},
			{
				"segments": ["AmazingFeature", "xshader", "passDark.frag"],
				"size": 2498,
				"sha256":
					"989b16c4b0d7d49f0706500b7be628ea57994d2fd3aa88b155ae9f0da2387ded",
			},
			{
				"segments": ["AmazingFeature", "xshader", "passLight.frag"],
				"size": 807,
				"sha256":
					"a15e9ce0f9e4e61111d6baa7248ab8c26eea9546a22c04e9b96bbcac77346bf5",
			},
		],
		"streams": [
			{
				"fps": 19,
				"hold": true,
				"strips": [
					{
						"directory": "AmazingFeature/seq/a",
						"prefix": "a_",
						"digits": 1,
						"startIndex": 1,
						"frames": 24,
						"width": 960,
						"height": 720,
						"size": 4992,
						"sha256":
							"d3cdd711a1c8e70551c5b7aaef21c2720e6e9bb1ca14ae1c6649fb47fc05e742",
					},
				],
			},
			{
				"fps": 19,
				"hold": true,
				"strips": [
					{
						"directory": "AmazingFeature/seq/l",
						"prefix": "l_",
						"digits": 1,
						"startIndex": 1,
						"frames": 24,
						"width": 960,
						"height": 720,
						"size": 7854,
						"sha256":
							"c0c3715613716d6876c6429010ca039c2f33d20ecefb02727322ddf91eec6225",
					},
				],
			},
		],
		"requiresSkin": true,
	},
] as const;
