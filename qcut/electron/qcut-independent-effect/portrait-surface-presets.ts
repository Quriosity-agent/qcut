export const PORTRAIT_SURFACES = [
	{
		"family": "portrait-effect",
		"kind": "portrait-surface",
		"effectId": "7414307666840866048",
		"name": "高光人物",
		"resourceId": "7406179353362436645",
		"packageHash": "cdc78a3ec57bf4853708174412f40f0b",
		"category": "34207",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "",
		"defaultValue": 0,
		"layout": "halo",
		"script": {
			"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiExportData.lua"],
			"size": 2720,
			"sha256":
				"f825834dc8b574efc6f1f8f2f35f5d34c82a1151fe48b3d2baf2565d4fb48458",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"6c08c258be992ac9dc48d6c7b8688517",
					"shaderGLES",
					"af1320c4e05290b31ec729eb47588c65.frag",
				],
				"size": 1214,
				"sha256":
					"05db3f2a4401bac754426841b9ad94df5e5cdd18b355c96ed1bc03af58d0c108",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"079d164325407f730b71a32bd234ab85",
					"shaderGLES",
					"cebd04b1b4a106e51477b19ffeb5a854.frag",
				],
				"size": 1549,
				"sha256":
					"0d1914e812b9024c50f3c76263349440372f44141a0e6b75bed73198b26cad85",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"b36778d873e4a6ee0fdf6c58a5cbfa14",
					"shaderGLES",
					"902d7e4c9989fe9cc1a2542800ecb724.frag",
				],
				"size": 171,
				"sha256":
					"1e8215c1e197daa5b1dfbee6c8c3a258a927a98a038a8fe47ed8d7a26b6ebbd7",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"d38e5a48066b34c94b6b794ee29c09a3",
					"shaderGLES",
					"17b5cbea4b70f40004aaba9f36b09635.frag",
				],
				"size": 1986,
				"sha256":
					"db9b0b69be2e946df0fa292a25a1d2f24d8ae502d4e8d98a5b4a049b2365d679",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"f6af4987035baaf7615633ff36668530",
					"shaderGLES",
					"60b1a22f64669070dda741ed18c15bf2.frag",
				],
				"size": 2605,
				"sha256":
					"f295c6103428c0052af7dae7a2cf01fb205905782506db80909759fd93ffe589",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"9429aa4fab8bde72f2eac5a00c370592",
					"shaderGLES",
					"d73ffd862b657e6ca51ab6e94284d73a.frag",
				],
				"size": 3605,
				"sha256":
					"1862752c51b2309b6797bbe300dbd6c058b00e6046335410aa2d031b17cab41b",
			},
		],
		"images": [],
		"clips": [],
		"streams": [],
	},
	{
		"family": "portrait-effect",
		"kind": "portrait-surface",
		"effectId": "7399498565791370536",
		"name": "人影爆闪",
		"resourceId": "7260741462269104697",
		"packageHash": "b186451b3dfee17dee9a81af5cc9acea",
		"category": "34207",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_color",
		"secondaryDefault": 0,
		"extraControls": [
			{
				"key": "effects_adjust_luminance",
				"defaultValue": 0.45,
			},
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 1,
			},
			{
				"key": "effects_adjust_background_animation",
				"defaultValue": 0.8,
			},
		],
		"layout": "flash",
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 26917,
			"sha256":
				"69caed373b029bc4d6842d4c82628e1b107389db35053afb5238f5da6cd30fa4",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"a39dead4b6fa13163a4a48ec3cc072e3",
					"shaderGLES",
					"9a15e2beb7e5b1b99844aa8db647066e.frag",
				],
				"size": 196,
				"sha256":
					"915447f58be73ecddc4f718cf1c06de3738e43c0ca39b77b96c15a7c2aa6014a",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"369e1c73a3d1c1fb018cc512a1f1f497",
					"shaderGLES",
					"166a7a5845add124687d8d67d362943b.frag",
				],
				"size": 1665,
				"sha256":
					"ac6417cbcd12fff8746e7045de3d7039a4a135f728ab7b1dd8ccc958b8abd38d",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"63e6913f1e53d4189dac7ab6c04cdba4",
					"shaderGLES",
					"3bbc5d361f490734e0a0b0a8e292d612.frag",
				],
				"size": 1665,
				"sha256":
					"ac6417cbcd12fff8746e7045de3d7039a4a135f728ab7b1dd8ccc958b8abd38d",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"6ae16e29ed0c751d48e48a1a8d94c03a",
					"shaderGLES",
					"f396ad238676b98ca2097f2847d179ee.frag",
				],
				"size": 3638,
				"sha256":
					"c553b098a22c6da501785ad3d60a83363fe8057a035770e33b49fbe1d37fa3d9",
			},
		],
		"images": [
			{
				"segments": ["AmazingFeature", "images", "bright_colrange.png"],
				"size": 322,
				"sha256":
					"c911efd32fc961b0b77a5d2d17d3fb9a88876d5a08043c4b5bd0afca269f4b7b",
				"width": 200,
				"height": 1,
			},
		],
		"streams": [],
		"clips": [],
	},
	{
		"family": "portrait-effect",
		"kind": "portrait-surface",
		"effectId": "7399499215602273571",
		"name": "X瞬移",
		"resourceId": "7265629618424517157",
		"packageHash": "6d08495f141128eb12eaf77c3a43f89e",
		"category": "40521",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_luminance",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_horizontal_shift",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 0.8,
			},
		],
		"layout": "teleport",
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 39934,
			"sha256":
				"77e59c95481be94a55faf2270cadd87da02139e0cbdaa8b463e9cc2cddfe12b1",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"95a6622bd6849a58087462b2f8221488",
					"shaderGLES",
					"2eea9fd80824bf0fa03f41673e798672.frag",
				],
				"size": 305,
				"sha256":
					"98d05e18b65a300cd6511673b4e8b179b070d1c2b2d15503e3139d5104693d6d",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"20b5ac2aaa3f3eb886a246346a1d7cf5",
					"shaderGLES",
					"c56324c5e13b3b28b3913e6741e03a6e.frag",
				],
				"size": 2336,
				"sha256":
					"d2cc6d6eccad0d12b50eddf227fb795bc901ceda89ed1b44bc1dde828e12fa58",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"9ed80c0e304b080324d3cb211eae89af",
					"shaderGLES",
					"66b1127796778792f8416bdbbde18c78.frag",
				],
				"size": 1861,
				"sha256":
					"25c648eb90667af21d1eb56abe84f8e39d578bff76f8e20a09b3ffcbf735bf19",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"1dacaab468ad1553d1645878ee1117fd",
					"shaderGLES",
					"de1f27b3c9fab6c8baac4858152123e5.frag",
				],
				"size": 3626,
				"sha256":
					"83d823c09e89649fb4f9504fc0333c051d38891509e7bf315a58bcc7d9bb950b",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"cfc224599b2a57ca411db3562f27acd8",
					"shaderGLES",
					"9353c3431b6e65970e60aba4bf9b5c67.frag",
				],
				"size": 1905,
				"sha256":
					"24ab6103a5fe97c1e443c3cc6842cdf48f5f66347bf94577ccef0efce4b59d74",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"711f5bc99a3669c3edd1e835c6b25680",
					"shaderGLES",
					"83f841bd3c3cb90e3548ea9b4beb09e1.frag",
				],
				"size": 719,
				"sha256":
					"f4fdba24608966642ee8dab802aa47e517209444f27c6880004f70d9c2195872",
			},
		],
		"images": [],
		"streams": [],
		"clips": [],
	},
] as const;
