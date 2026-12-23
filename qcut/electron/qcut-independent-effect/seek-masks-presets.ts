export const SEEK_MASKS_PRESETS = [
	{
		"family": "seek",
		"kind": "circle-split",
		"effectId": "7399492276994477347",
		"name": "圆形分屏",
		"resourceId": "7298664552793641522",
		"packageHash": "c23f8e8ee60b13bf1194f34c9a828bb8",
		"category": "7728",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_filter",
		"secondaryDefault": 0.1,
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/b270e4a84ea3608a621b7c99e42fd70e/shaderGLES/b05a4d415bba35157df6950564bd1a90.frag",
			"size": 3328,
			"sha256":
				"29d3be4dc0dae5bf8bf084559557a9fbf16188987dba29a5b6a0bc69a1e3ec08",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/6714e21f671a8030b6125da4843cf236/shaderGLES/7cbe45a58678991602be6b40aca8415e.frag",
				"size": 715,
				"sha256":
					"0ad258e10903e7d6d52fcd07d9c6b33861641aced333f87f37331a4217d5b1a4",
			},
		],
		"textures": [
			{
				"name": "filter.png",
				"file": "AmazingFeature/image/filter.png",
				"size": 207083,
				"sha256":
					"ad920ba45ce41a189f8203fb66a33f9ed9a4dec14e050a565509b1c236f3c6b7",
				"width": 1024,
				"height": 1024,
				"jpegTable": true,
			},
		],
		"streams": [
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/seq/mask",
						"prefix": "mask_",
						"frames": 259,
						"width": 512,
						"height": 512,
						"size": 6610185,
						"sha256":
							"5e549a82c94bce05460967fdf57278f9e601bd38e5cf50ec18784aab916998aa",
						"digits": 5,
					},
				],
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/SeekModeScript.lua",
			"size": 21239,
			"sha256":
				"8603d7eada1fce8924ecbe44c68b316f43a2d476c57353fb87fb38ca8476a8c4",
		},
	},
	{
		"family": "seek",
		"kind": "ink-border",
		"effectId": "7399492758873885987",
		"name": "手写边框",
		"resourceId": "7111253709614486029",
		"packageHash": "6a59bdf7a12a7275183715b7f8ea4e9d",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_color",
		"defaultValue": 0,
		"secondarySlider": "effects_adjust_filter",
		"secondaryDefault": 0.8,
		"extraControls": [
			{
				"key": "effects_adjust_noise",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.26,
			},
			{
				"key": "sticker",
				"defaultValue": 1,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/6a004a6d29352ea99b8df6d54ef37813/shaderGLES/70ca0dfaad9a24d86d06916b8c4939be.frag",
			"size": 13077,
			"sha256":
				"b09d134c3585af3b9978beaca052c692fe8eb25d0c2621f548fb62aeb41a408e",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/27c7f1eb3e79f299a7efd4c7e04d166f/shaderGLES/c0e91533c83addbaf8a6c5926313cb9a.frag",
				"size": 13218,
				"sha256":
					"3045043ebcc38880650751c3dbe02142df4fc96a826c7e41a6467fd8534d43b1",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/b51645d5a33e4682a29668ed2f6c1426/shaderGLES/2bf6ca08d92b6670569289fa32dc42ae.frag",
				"size": 12933,
				"sha256":
					"90954fe8e04473f2c09e637cb3ab04d894a59b8687bdd36068ff81835a32d059",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/b51645d5a33e4682a29668ed2f6c1426/shaderGLES/2bf6ca08d92b6670569289fa32dc42ae.vert",
				"size": 4326,
				"sha256":
					"7390d7089404f69bffa967bed13dae504b17d9ead8028951578b05cb4bc448f7",
			},
		],
		"textures": [
			{
				"name": "filter.png",
				"file":
					"AmazingFeature/prefabs/normal_amaz/effect_pack/down_AmazingFeature/image/filter.png",
				"size": 242360,
				"sha256":
					"d0c530e945bb2eff9c9343babd75a9c36125977b05ff16f5ef4dbb9eb87d3f01",
				"width": 512,
				"height": 512,
			},
			{
				"name": "color.png",
				"file":
					"AmazingFeature/prefabs/normal_amaz/effect_pack/up_AmazingFeature/image/color.png",
				"size": 4122,
				"sha256":
					"e7e5e7e5f3f833e51b73a13358a73132d243b79017735533ad94071dd863b08e",
				"width": 750,
				"height": 3,
			},
			{
				"name": "zaodian.png",
				"file": "AmazingFeature/prefabs/noise_amaz/seq/zaodian/zaodian.png",
				"size": 636843,
				"sha256":
					"4d260eadf9a98f59a8c038b3a2e98660a62eca4b6029a503ce625d363b1d35ce",
				"width": 853,
				"height": 1280,
			},
			{
				"name": "1-1.png",
				"file":
					"AmazingFeature/prefabs/normal_amaz/effect_pack/down_AmazingFeature/seq/1-/1-1.png",
				"size": 251781,
				"sha256":
					"a371f16fbf374621f77c9a187556f8911d14f673a2f8a6221eb34295fadfdc60",
				"width": 720,
				"height": 720,
			},
			{
				"name": "3-4.png",
				"file":
					"AmazingFeature/prefabs/normal_amaz/effect_pack/down_AmazingFeature/seq/3-/3-4.png",
				"size": 268708,
				"sha256":
					"438351731e448fe13a9302b21e9f8f60052b11781eca2662190450ce81adb01b",
				"width": 720,
				"height": 960,
			},
			{
				"name": "4-3.png",
				"file":
					"AmazingFeature/prefabs/normal_amaz/effect_pack/down_AmazingFeature/seq/4-/4-3.png",
				"size": 274292,
				"sha256":
					"8ed3846a0e5250e1611665566589117e6dfecbb3465a558d3ba1e4a722d66857",
				"width": 960,
				"height": 720,
			},
			{
				"name": "9-16.png",
				"file":
					"AmazingFeature/prefabs/normal_amaz/effect_pack/down_AmazingFeature/seq/9-/9-16.png",
				"size": 328064,
				"sha256":
					"cb532360ef6c47d48ee0c802fdd3865260db80c1cc3e535116b8d4f4342ff232",
				"width": 720,
				"height": 1280,
			},
			{
				"name": "16-9.png",
				"file":
					"AmazingFeature/prefabs/normal_amaz/effect_pack/down_AmazingFeature/seq/16-/16-9.png",
				"size": 373776,
				"sha256":
					"b8729d1576b232b53d6ad3382ab4731dcb9cd2f4e27bd49e9dfa2798ecd0e87d",
				"width": 1280,
				"height": 720,
			},
		],
		"streams": [
			{
				"fps": 12,
				"strips": [
					{
						"directory":
							"AmazingFeature/prefabs/normal_amaz/effect_pack/up_AmazingFeature/seq/Untitled",
						"prefix": "",
						"frames": 6,
						"width": 720,
						"height": 720,
						"size": 295349,
						"sha256":
							"1a423e15e31aaebd2d33f9d81c18c30c1b37af49f35af0ce4a8bc0fe72009201",
						"startIndex": 1,
					},
					{
						"directory":
							"AmazingFeature/prefabs/normal_amaz/effect_pack/up_AmazingFeature/seq/Untitled_2",
						"prefix": "",
						"frames": 6,
						"width": 720,
						"height": 960,
						"size": 328975,
						"sha256":
							"79355d2a355832a521eecfbcb13ca00c560ccd04bd4faadef20c143cbbce0218",
						"startIndex": 1,
					},
					{
						"directory":
							"AmazingFeature/prefabs/normal_amaz/effect_pack/up_AmazingFeature/seq/Untitled_3",
						"prefix": "",
						"frames": 6,
						"width": 960,
						"height": 720,
						"size": 326174,
						"sha256":
							"071969e2519b2e0c879c0830d004fc73b491e89fb22082388ca611f18fcf65d5",
						"fileNumbers": [1, 2, 3, 5, 6, 7],
					},
					{
						"directory":
							"AmazingFeature/prefabs/normal_amaz/effect_pack/up_AmazingFeature/seq/Untitled_4",
						"prefix": "",
						"frames": 6,
						"width": 720,
						"height": 1280,
						"size": 370278,
						"sha256":
							"4a4758fae400fc9c7bd0413028b3deb1b2c4127da66a0f80e013043f66d8b364",
						"startIndex": 1,
					},
					{
						"directory":
							"AmazingFeature/prefabs/normal_amaz/effect_pack/up_AmazingFeature/seq/Untitled_5",
						"prefix": "",
						"frames": 6,
						"width": 1280,
						"height": 720,
						"size": 407346,
						"sha256":
							"abf54d2b996987b51a17fd0adf22e7ff468a335996cb3429696bf1ae093e6cb4",
						"startIndex": 1,
					},
				],
				"rgbaAlpha": true,
			},
		],
	},
] as const;
