export const PORTRAIT_BILLBOARDS = [
	{
		"family": "portrait-effect",
		"kind": "portrait-billboard",
		"effectId": "7395460887533866275",
		"name": "美味召唤",
		"resourceId": "7073398095186235935",
		"packageHash": "83cae56ff9708b39b3487ed112d2e337",
		"category": "31759",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_vertical_shift",
		"defaultValue": 0.6,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "sticker",
				"defaultValue": 1,
			},
			{
				"key": "effects_adjust_background_animation",
				"defaultValue": 1,
			},
		],
		"layout": "snack",
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 4213,
			"sha256":
				"a34d9b9ae8e95ced9d47f67899fcee7b0051478a8807f12b215576b365f44a9f",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"c886027076692c8e0ffbd78398bfb790",
					"shaderGLES",
					"223b9b04f74c81f6f5db500172e7d848.frag",
				],
				"size": 835,
				"sha256":
					"583ae9e88b7fa23a3ff6572e6a309abd385180f182bdad2ddfb83ec9723950f0",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"292c6784693c561eeca0b81a3e68e121",
					"shaderGLES",
					"9be1fbce126aa0b7b9e635592672e8b3.frag",
				],
				"size": 3847,
				"sha256":
					"8f7e6aa12e690dc0f08be1076f1c74ba9319d4624a1c1ded1d9b9236ed2480db",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"bac5271616070795360c8afd449ddc3f",
					"shaderGLES",
					"b1d4ef7402a519cf8113a6c9a1d4030b.frag",
				],
				"size": 11873,
				"sha256":
					"2faf50e3f43c2c74764667b4d1f0d158012fc95ee726c74b47c961780af57f33",
			},
		],
		"images": [],
		"streams": [
			{
				"fps": 16,
				"strips": [
					{
						"directory": "AmazingFeature/seq/zi",
						"prefix": "zi_",
						"digits": 2,
						"width": 640,
						"height": 360,
						"frames": 79,
						"size": 3866069,
						"sha256":
							"bbadf3a72da4f9c2f486b14e2da48f0af9792f4648594de961117c60c0a6ea1f",
					},
				],
				"paletteAlpha": true,
			},
			{
				"fps": 16,
				"strips": [
					{
						"directory": "AmazingFeature/seq/qj",
						"prefix": "qj_",
						"digits": 2,
						"width": 560,
						"height": 420,
						"frames": 79,
						"size": 1029031,
						"sha256":
							"6ae1f645b142a91f3357ed947d578a17d85226674a2b69124ad3d62cf40cefdb",
					},
				],
				"paletteAlpha": true,
			},
		],
	},
] as const;
