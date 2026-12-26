export const PORTRAIT_LIGHTS = [
	{
		"family": "portrait-effect",
		"kind": "portrait-light",
		"effectId": "7395461712549301519",
		"name": "神明少女",
		"resourceId": "6906817277316829703",
		"packageHash": "359594beaccbb5c1420bbf7d1bd9afea",
		"category": "31759",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_soft",
		"defaultValue": 0.25,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 1,
		"layout": "aureole",
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 3368,
			"sha256":
				"08ac0630e864d23977f60af69d7bbef68c928063772e6e4ba17dc31c9dcca516",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"d68e1592769528715442a5afc47ee9b1",
					"shaderGLES",
					"57586843a9a207cbee47bfe0993063a4.frag",
				],
				"size": 2181,
				"sha256":
					"87a489cd2a122852f9d89efa213ad10483fb5695d4b858d62e8d633741949b25",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"00bbc4b500662223092ef5d47b2e895e",
					"shaderGLES",
					"17240b0db89d19e8ba921af1d236122c.frag",
				],
				"size": 2751,
				"sha256":
					"94b32bd835bf9d08f400889cb31460359860159961a67c04950937bb1b7a6ede",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"0f3304fb98f207abf5ceaa809ace7d0e",
					"shaderGLES",
					"510833936fa8f5b891475addaab2a7a0.frag",
				],
				"size": 2656,
				"sha256":
					"0b5485bd571473d8606c2d83f51207124897997573805933c34fc6319b311082",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"ae20903c4c80922eae7d0ad1aff68ea2",
					"shaderGLES",
					"c311547f82fa690662e808818fee73f1.frag",
				],
				"size": 3444,
				"sha256":
					"fbbbcda07d5df18797f893f573dead12484a3ae5ea429e425e067e5a366cabe0",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"e026733001b19fb6a5be237ea4613678",
					"shaderGLES",
					"68ce874d7238212929e1d5bd6fd98f5a.frag",
				],
				"size": 243,
				"sha256":
					"1daa75c007305b9dd9142067d6d97db6c694d69367b6c8d672c96778eb64ba26",
			},
		],
		"images": [],
		"streams": [
			{
				"fps": 8,
				"strips": [
					{
						"directory": "AmazingFeature/seq/godGirl",
						"prefix": "godGirl_",
						"digits": 5,
						"width": 445,
						"height": 250,
						"frames": 79,
						"size": 1668227,
						"sha256":
							"26275d49ae181f2e8fd9038415746ff67629393c7f59145eafc675f0905781d1",
					},
				],
			},
		],
	},
] as const;
