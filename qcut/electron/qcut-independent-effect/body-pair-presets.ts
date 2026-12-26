export const BODY_PAIRS = [
	{
		"family": "portrait-effect",
		"kind": "body-pair",
		"effectId": "7399499441159294248",
		"name": "舞者 II",
		"resourceId": "7000629698401145352",
		"packageHash": "f3e0670e6717913b32e07322aa116fdd",
		"category": "34207",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_size",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_vertical_shift",
		"secondaryDefault": 0.6,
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
						"directory": "AmazingFeature/seq/5-qiu",
						"prefix": "5-qiu_",
						"digits": 5,
						"width": 300,
						"height": 300,
						"frames": 12,
						"size": 98314,
						"sha256":
							"9befdfeff69492b6a8e4b76bfe5a6f1a6d1b4984f518fe0878759c1ab738aa2f",
					},
				],
				"paletteAlpha": true,
			},
			{
				"fps": 16,
				"strips": [
					{
						"directory": "AmazingFeature/seq/danger1",
						"prefix": "danger1_",
						"digits": 5,
						"width": 460,
						"height": 193,
						"frames": 20,
						"size": 265045,
						"sha256":
							"0289707956c64d56c748c7c406494ccfadc82da92fca66ff529cafaf93f7e4ce",
					},
				],
				"paletteAlpha": true,
			},
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 6698,
			"sha256":
				"1cf98bb0987a07c51947b077077c287a9ec1a3ff372304bfc1a8ba90404f650e",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"743439b44f93bd9a2ea5d742e265bbce",
					"shaderGLES",
					"aaf8433911d455f13239e0a8a55217d8.frag",
				],
				"size": 705,
				"sha256":
					"a174afbced2e6ef9b1a4844315ddd36fe0634cb375889b42c0b3469b463d71a0",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"3baea7dea2edd5f8ab1a11ebd4feb58a",
					"shaderGLES",
					"cd4a016354e02067543e028824291eca.frag",
				],
				"size": 1037,
				"sha256":
					"42f6f19c3e323261ac202f2d43ac0f37e14f655bf7c3df8708d9e22f26eb5dbb",
			},
		],
		"layout": "dancer",
		"dimensions": [
			[0.42, 0.42],
			[0.28, 0.1176],
		],
		"needsPose": true,
		"controls": [
			{
				"segments": ["AmazingFeature", "lua", "MotionTestSimple.lua"],
				"size": 8231,
				"sha256":
					"77d063cfdf521b63ed3cad64f9c209252fe16bfbf200bf43e74928b220646acd",
			},
		],
	},
	{
		"family": "portrait-effect",
		"kind": "body-pair",
		"effectId": "7399499116490886434",
		"name": "机械环绕 I",
		"resourceId": "6986465789259813406",
		"packageHash": "d4d13d3df37c9a9fb406827510c4174f",
		"category": "34207",
		"vip": true,
		"defaultDurationMs": 5000,
		"requiresMatte": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_vertical_shift",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_size",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_color",
				"defaultValue": 1,
			},
		],
		"streams": [
			{
				"fps": 24,
				"strips": [
					{
						"directory": "AmazingFeature/seq/2-huan4",
						"prefix": "2-huan2_",
						"digits": 5,
						"width": 500,
						"height": 500,
						"frames": 88,
						"size": 1798865,
						"sha256":
							"e5e4ff6698bff26952251f8a511277e2ad00fef7e74e5d92987e2d8afdc69daa",
					},
				],
				"paletteAlpha": true,
			},
			{
				"fps": 24,
				"strips": [
					{
						"directory": "AmazingFeature/seq/2-huan3",
						"prefix": "2-huan1_",
						"digits": 5,
						"width": 500,
						"height": 500,
						"frames": 72,
						"size": 2017861,
						"sha256":
							"e3cf724d07e77fd807d51cdb971a40616a55be6dfd4d0588115ee697ed961713",
					},
				],
				"paletteAlpha": true,
			},
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 46391,
			"sha256":
				"3c81c4f8e226d1d288984cb6854092d1cadcd1d795d79839fa2464e4111d377b",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"cc74d07a504727c679d10135d86047e4",
					"shaderGLES",
					"99a072c22b5864f52938f6befaff81b5.frag",
				],
				"size": 1294,
				"sha256":
					"2b1c07f5f9b0e72f57c3e18b380769f8597ada8fe5c29348921e9c6dc6ea99b3",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"d39fd608e1794b081019b9f917ccfe65",
					"shaderGLES",
					"aad995eda80c190e21d3e773c8456888.frag",
				],
				"size": 3975,
				"sha256":
					"bb2a666a45529e73671591741cccd96bc943be98f2f281d7b4a6f5ca09d5f9a2",
			},
		],
		"layout": "orbit",
		"needsPose": true,
		"reference": 0.21779211,
		"rings": [
			{
				"basis": [-0.44284868, 0.00970688, 0.10280443, 0.18521749],
				"growth": 0.4,
				"travel": -0.25,
			},
			{
				"basis": [-0.44765606, -5e-8, 0.07932651, 0.18547175],
				"growth": 0.1,
				"travel": 0.1,
			},
		],
	},
] as const;
