export const BODY_JOINTS = [
	{
		"family": "portrait-effect",
		"kind": "body-anchor",
		"effectId": "7399498090287254784",
		"name": "破碎的心",
		"resourceId": "7008077860397126158",
		"packageHash": "cbf20ec7a415ac47e5d4c6fc4becf67c",
		"category": "34207",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_vertical_shift",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_color",
				"defaultValue": 1,
			},
		],
		"streams": [
			{
				"fps": 16,
				"strips": [
					{
						"directory": "cleanAvatar3D/seq/6-xin",
						"prefix": "6-xin_",
						"digits": 5,
						"width": 150,
						"height": 150,
						"frames": 32,
						"size": 286158,
						"sha256":
							"c7bf965bbfed93de234038890d6bc30709664a9f6dcd036a9c2e4b4805529936",
					},
				],
			},
		],
		"script": {
			"segments": ["cleanAvatar3D", "lua", "anim", "SeekModeScript.lua"],
			"size": 8352,
			"sha256":
				"56629bfe4374cce720b38cac63d3df307bc3d90db2c8134c6efc5fa36d146dc2",
		},
		"shaders": [
			{
				"segments": [
					"cleanAvatar3D",
					"Library",
					"ShaderData",
					"796aad51b5127f0d9f3dd2bb67bfffd0",
					"shaderGLES",
					"a3911bd4303aef37be9ec8bad6a9bfc2.frag",
				],
				"size": 1329,
				"sha256":
					"ea4cdb433580879b8e0d062bd3763e3e743df0a3ac3467ee8028b024c7a4cc58",
			},
			{
				"segments": [
					"cleanAvatar3D",
					"Library",
					"ShaderData",
					"d5dd2d2d4bea977760b18eddb9d98d9a",
					"shaderGLES",
					"85c1b146167e5a0a6c12af3c2d2788ac.frag",
				],
				"size": 670,
				"sha256":
					"719fb7292791b479187000c6e16413025b3c78e32ed6e32cb0e2220e1a926bda",
			},
		],
		"controls": [
			{
				"segments": [
					"cleanAvatar3D",
					"pass",
					"skeleton2DStencil",
					"lua",
					"SkeletonControlCenter.lua",
				],
				"size": 6719,
				"sha256":
					"0c98cf96e3c16b7ba6edf3a3a5278056ab61f8738cdede868527e0fd8f5e06ce",
			},
		],
		"layout": "broken",
		"rig": {
			"anchor": 1,
			"size": 0.5,
			"shift": -0.13,
			"start": 0.2,
			"rest": [-0.0125, 0.209375, 0.7996398],
		},
	},
	{
		"family": "portrait-effect",
		"kind": "body-anchor",
		"effectId": "7399499214956350735",
		"name": "恶魔尾巴",
		"resourceId": "7001021232371995149",
		"packageHash": "cca174beec8336974e2c94b16e112116",
		"category": "34207",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_size",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_color",
		"secondaryDefault": 1,
		"extraControls": [
			{
				"key": "effects_adjust_vertical_shift",
				"defaultValue": 1,
			},
		],
		"streams": [
			{
				"fps": 16,
				"strips": [
					{
						"directory": "cleanAvatar3D/seq/5-Tail",
						"prefix": "5-Tail_",
						"digits": 5,
						"width": 300,
						"height": 300,
						"frames": 21,
						"size": 149426,
						"sha256":
							"02a98dbbaacafe0468b8947cd900e020a504562e52d536a8ccc2b1221e8817d0",
					},
				],
				"paletteAlpha": true,
			},
		],
		"script": {
			"segments": ["cleanAvatar3D", "lua", "anim", "SeekModeScript.lua"],
			"size": 1903,
			"sha256":
				"b0c9dbe86123d3a5712c157a77be6f3d0ff174784f69a7f47be0d51bdc1ddbf7",
		},
		"shaders": [
			{
				"segments": [
					"cleanAvatar3D",
					"Library",
					"ShaderData",
					"847e6171977635386339e7f3824e1337",
					"shaderGLES",
					"0bfebad13bb3a1c90bff1d55478d5257.frag",
				],
				"size": 1315,
				"sha256":
					"9ccb005dfa63f8fc21705d0bd74dd3b6104c71f011e0ab514dbd2cbe29215a91",
			},
			{
				"segments": [
					"cleanAvatar3D",
					"Library",
					"ShaderData",
					"3bb783d9c1aa0187405ed35b6a555245",
					"shaderGLES",
					"e86aafc1c9969097b3383f36ed3a9c3d.frag",
				],
				"size": 670,
				"sha256":
					"719fb7292791b479187000c6e16413025b3c78e32ed6e32cb0e2220e1a926bda",
			},
		],
		"controls": [
			{
				"segments": [
					"cleanAvatar3D",
					"pass",
					"skeleton2DStencil",
					"lua",
					"SkeletonControlCenter.lua",
				],
				"size": 4887,
				"sha256":
					"719f149b8e0acc74dbf731f6bb4a4501b8741bcd8901e41d00b3de46c05d9536",
			},
		],
		"layout": "tail",
		"rig": {
			"anchor": 11,
			"size": 1,
			"shift": 0,
			"start": 0,
			"rest": [0.0125, -0.1875, 0.578671875],
		},
	},
] as const;
