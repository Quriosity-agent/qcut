export const BODY_SHOULDERS = [
	{
		"family": "portrait-effect",
		"kind": "body-shoulder",
		"effectId": "7395461309237611828",
		"name": "我麻了",
		"resourceId": "7030722591358718494",
		"packageHash": "ddb37dec1abe8990a00e3ba2a3c0445f",
		"category": "31759",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_size",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_vertical_shift",
		"secondaryDefault": 0.5,
		"streams": [
			{
				"fps": 16,
				"strips": [
					{
						"directory": "AmazingFeature/seq/front",
						"prefix": "front_",
						"digits": 1,
						"width": 512,
						"height": 512,
						"frames": 72,
						"size": 2149548,
						"sha256":
							"345bba19c641e833859209c49bb836f80a7812eb61b5e9f929cf76b6c9450956",
					},
				],
				"paletteAlpha": true,
			},
		],
		"layout": "shock",
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 6487,
			"sha256":
				"77a9b8278c4febeaee0ee898248b28ed5b0a916f28d171eeca7425603de19889",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"b6af646fbad7de871164ea05070c449f",
					"shaderGLES",
					"6f0219d823f1b208eadb94fca90ac0d9.frag",
				],
				"size": 298,
				"sha256":
					"76d0d3bca3a9af5746cb62bf98d6207942c98295e0e84b2d55a9698644456866",
			},
		],
		"anchors": [
			{
				"joint": 1,
				"x": 0.04,
				"y": -0.15,
				"pivotX": 0,
				"pivotY": 0,
			},
		],
	},
	{
		"family": "portrait-effect",
		"kind": "body-shoulder",
		"effectId": "7395460910199950592",
		"name": "中刀",
		"resourceId": "7029514054179754510",
		"packageHash": "a6dd3abb26c8a412de94b7c9a3fbda0d",
		"category": "31759",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_size",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_vertical_shift",
		"secondaryDefault": 0.5,
		"streams": [
			{
				"fps": 16,
				"strips": [
					{
						"directory": "AmazingFeature/seq/FDL_2",
						"prefix": "FDL_",
						"digits": 1,
						"width": 351,
						"height": 554,
						"frames": 36,
						"size": 1125003,
						"sha256":
							"70cee43a3ba91b08590f4e16b46f99532c104f5654b63bcc5bddf22af9eb8320",
					},
				],
				"rgbaAlpha": true,
			},
			{
				"fps": 16,
				"strips": [
					{
						"directory": "AmazingFeature/seq/FDR",
						"prefix": "FDR_",
						"digits": 1,
						"width": 357,
						"height": 574,
						"frames": 36,
						"size": 1431727,
						"sha256":
							"e5fa206a8258a6c72f7b566adfee0743718d73ac49c17cd37e6c1586f8b0fb16",
					},
				],
				"rgbaAlpha": true,
			},
		],
		"layout": "knives",
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 8676,
			"sha256":
				"5f6f3d2885ee822cd964cd4ff79d56cb5021487dbb8a01e821d368ccf301d97e",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"eb2499648c673d6e92e57746171f4710",
					"shaderGLES",
					"da6f08d33dbf3d29c666ff7e3188dd3a.frag",
				],
				"size": 298,
				"sha256":
					"76d0d3bca3a9af5746cb62bf98d6207942c98295e0e84b2d55a9698644456866",
			},
		],
		"anchors": [
			{
				"joint": 2,
				"x": -0.117,
				"y": 0.134,
				"pivotX": 0.8,
				"pivotY": -0.9,
			},
			{
				"joint": 5,
				"x": 0.15,
				"y": 0.04,
				"pivotX": -1.5,
				"pivotY": -0.5,
			},
		],
	},
] as const;
