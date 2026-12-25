// The glass pair and flare use the 2,534-tick movie duration, not the shorter 30 fps media timeline.
const squareOverlayFps = (76 * 1000) / 2534;

export const LAYER_WINDOW_PRESETS = [
	{
		"family": "seek",
		"kind": "butterfly-window",
		"effectId": "7637104454549900568",
		"name": "开窗见蝶",
		"resourceId": "7637104454549900568",
		"packageHash": "20b80e0777caf7fb039f146d136f8571",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_luminance",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_color",
				"defaultValue": 0.5,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiContrast/xshader/shaderLib/shaderGLES/f680191d3693bd2b4ffb31e7902fa399.frag",
			"size": 1966,
			"sha256":
				"b01fe5fe33d63ae0839f2d89e9fda9a7fe5c062779bb615f8de0834e8819235d",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiSaturation/xshader/shaderLib/shaderGLES/e2647663d9a4d2e4272be5df1b56c8c3.frag",
				"size": 606,
				"sha256":
					"774ebaf8b2b3191ee66deda1fa3824d51f95eb1579727b25d8f42cd36c7321d1",
			},
			{
				"file":
					"AmazingFeature/effects/LumiTemperatureTone/xshader/shaderLib/shaderGLES/f6f986ea59ba02168b51f0f14e3b21b4.frag",
				"size": 457,
				"sha256":
					"6c71667cd99dfa654e4f7cd53723fb3858429666ee73156b7595e4f0bc17d2b8",
			},
			{
				"file":
					"AmazingFeature/effects/LumiGaussianBlur/xshader/shaderLib/shaderGLES/3cdb1c4f5b7f78cd677e4d9e4208c2f6.frag",
				"size": 4189,
				"sha256":
					"e29ce68714d322f2caedddba9cab45e4e04f228da584af8273fb26e1d15dc9c7",
			},
			{
				"file":
					"AmazingFeature/effects/LumiGaussianBlur/xshader/shaderLib/shaderGLES/fb87d49c516c36d90d1c3bd5cd8dfdc4.frag",
				"size": 4153,
				"sha256":
					"44c9b16e34754437997911f28b52bb2e5013e08cae27f0f8edbba2704ad0ec08",
			},
		],
		"textures": [],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 54689,
			"sha256":
				"ba543a8f2662bd62b40ee6b64382fe1ec6c5ddc656c1856b8037d06b1e4cc902",
		},
		"streams": [
			{
				"fps": 25,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/916hudie2",
						"prefix": "916hudie2_",
						"frames": 75,
						"width": 281,
						"height": 500,
						"size": 911358,
						"sha256":
							"2ec1dd676d69b3be2069d6e0565ab702e5480864f11f4c3ecc40bed50284dcd5",
						"digits": 5,
					},
				],
			},
		],
		"clips": [
			{
				"file": "AmazingFeature/resource/video/11hou.mp4",
				"size": 72240,
				"sha256":
					"73e5a52001e3af7993934f57b19f0ab7672508c43091d41ffe4fd96b957a87bd",
				"width": 600,
				"height": 600,
				"frames": 76,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/11alpha.mp4",
				"size": 29939,
				"sha256":
					"df16906142d107b2e41c71ec8c9c2f9a3143439c0c07d6df16df0e32bb96db76",
				"width": 600,
				"height": 600,
				"frames": 76,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/11-100.mp4",
				"size": 10830,
				"sha256":
					"7904830487cf0ac166dc843303f2efb6e19facf20774eb523bfe4ce3570e63b7",
				"width": 100,
				"height": 100,
				"frames": 76,
				"fps": squareOverlayFps,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/11-100-bolialpha.mp4",
				"size": 9071,
				"sha256":
					"7d7d7d60156d9f2a7c26f69bb5516db25c1d6f19d7c9b6900610bed0969683a0",
				"width": 100,
				"height": 100,
				"frames": 76,
				"fps": squareOverlayFps,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/11qian.mp4",
				"size": 254371,
				"sha256":
					"6f5ede1f084260d4992109e9afd451625b2d78f614088d305bdcad5536d0f4b9",
				"width": 600,
				"height": 600,
				"frames": 76,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/11alpha_0.mp4",
				"size": 151822,
				"sha256":
					"85cfa2c101f5f144a171dba483c7e8d01a5010aac812d8ca2d50518f71ea5482",
				"width": 600,
				"height": 600,
				"frames": 76,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/11guang.mp4",
				"size": 90442,
				"sha256":
					"87c255c25d83543f8c27fd7092041ec0659faf0f69fa566cd17b23804f5191b5",
				"width": 350,
				"height": 350,
				"frames": 76,
				"fps": squareOverlayFps,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/169hou.mp4",
				"size": 130412,
				"sha256":
					"fda8fb438efc6944b4c709eb3d91e7be58ce93b63e07e09d39cb0048b5735577",
				"width": 600,
				"height": 336,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/169alpha.mp4",
				"size": 41711,
				"sha256":
					"e2984b9f96e688fd04475a4b428dd80e44386f8a8f0d8bb5bd9d3df10ac6b538",
				"width": 600,
				"height": 336,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/169-100.mp4",
				"size": 9118,
				"sha256":
					"f49fba76d6368c8d534517b037e35928c0f0059417908c5a3b5249573292bc8b",
				"width": 100,
				"height": 56,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/169-100-.mp4",
				"size": 8040,
				"sha256":
					"ee0d2343fb4efe6ffe6af4ad12d3bd0eac63dff254b6e4aa834ad313885fde38",
				"width": 100,
				"height": 56,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/169qian.mp4",
				"size": 225573,
				"sha256":
					"d0e5e0e5ea34fdfa630e97f576161db44ca56550ac9c8211caefe634fd89ca0b",
				"width": 600,
				"height": 336,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/169alpha_0.mp4",
				"size": 146307,
				"sha256":
					"291d49784530707e4d2266f854c9a069fe16abdf52bb2c2b46fc24a44bee1747",
				"width": 600,
				"height": 336,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/169guang.mp4",
				"size": 81105,
				"sha256":
					"8bcbbf1b1e5a141ea72107efe952fbef15d3611881438a956333fcb6251f18c2",
				"width": 350,
				"height": 196,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/185hou.mp4",
				"size": 116795,
				"sha256":
					"53f003866eae0fdab490d5e4daf387d5f5693561854f384ae8ca58179335f6fa",
				"width": 600,
				"height": 324,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/185alpha.mp4",
				"size": 35902,
				"sha256":
					"a11ff6fd9aa3e0fddbabb976a337c7c6f9fa18d82ceeb0dfc90a43a07d055db4",
				"width": 600,
				"height": 324,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/185-100.mp4",
				"size": 10585,
				"sha256":
					"40eface4caa35dbe892c3535f9a2308a87e955bd4a09531603cade225aba7986",
				"width": 100,
				"height": 54,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/185-100-bolialpha.mp4",
				"size": 9854,
				"sha256":
					"34ba3db45776a3122f2b10d40a66b40612e3a14cddcb0f03926e5111b2765b8e",
				"width": 100,
				"height": 54,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/185qian.mp4",
				"size": 254572,
				"sha256":
					"071a0dcdd5357a6ce9efa492f234c50a6235ed45d8b5ec13b9fc32a22fb2b992",
				"width": 600,
				"height": 324,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/185alpha_0.mp4",
				"size": 168262,
				"sha256":
					"aeca259b5570098ccbaf9c5fe883113abef8b22fba819a9613a8e061c99c30a9",
				"width": 600,
				"height": 324,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/185guang.mp4",
				"size": 77520,
				"sha256":
					"3a81cbc142a0933d75ae3ed90fb3626758bb5a0e2e35529670164925cfee9461",
				"width": 350,
				"height": 188,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/21hou.mp4",
				"size": 93936,
				"sha256":
					"6b91d9352d0d5f4d0a3efaf1271b10f731b343da47a18456509199822198f267",
				"width": 600,
				"height": 300,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/21alpha.mp4",
				"size": 34606,
				"sha256":
					"767f9ef97aa9621344f5a6a2aa5d81d2580781e37f46f498eebf09ce04d981df",
				"width": 600,
				"height": 300,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/21-100.mp4",
				"size": 9382,
				"sha256":
					"ebd055963d6187ef88574ad7c95590caced5b3e0ca595a0ee8bb67550b7507fd",
				"width": 100,
				"height": 50,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/21-100-bolialpha.mp4",
				"size": 8578,
				"sha256":
					"c980a304b88f0b50380e464e594aa18beefc9c9c30a5491ab44398be264476d5",
				"width": 100,
				"height": 50,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/21qian.mp4",
				"size": 249727,
				"sha256":
					"a78ecfb5c7fee14409aef8e32236a7078576da060c2c14ad5fe839b6a86ccf01",
				"width": 600,
				"height": 300,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/21alpha_0.mp4",
				"size": 163449,
				"sha256":
					"8ac9662146b78fa41f921418d7f94294f930fc3f48c85bde0868f03a3f7471f9",
				"width": 600,
				"height": 300,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/21.guang.mp4",
				"size": 73952,
				"sha256":
					"197bce9493d07c3172d9393b92bfa3d0bc0f6825b91eb211a4fc34b775f5684e",
				"width": 350,
				"height": 174,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/235-700hou.mp4",
				"size": 139873,
				"sha256":
					"53f337cc5839a9e4d5ec9015a96ad5c18eca843711613711efd9f54583cf5b65",
				"width": 700,
				"height": 298,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/235-700-alpha_0.mp4",
				"size": 45791,
				"sha256":
					"1efb83c3132aea210478859761d5ce4881bb161e71724899d3d50a0437e33fbc",
				"width": 700,
				"height": 298,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/235-100.mp4",
				"size": 8655,
				"sha256":
					"6888eaded3f43dac1611f49775dbba4b2e3514ad036b8c57927c752830ba967c",
				"width": 100,
				"height": 42,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/235-100-bolialpha.mp4",
				"size": 8143,
				"sha256":
					"c0f7fe671aa2f631bf7d6ae044fe123d75e6614e250ebdcdb5430f6f4e424669",
				"width": 100,
				"height": 42,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/235-700.mp4",
				"size": 238181,
				"sha256":
					"9dcb725a27a9d5e76462be2c9a66243301b45f6425526b8589a87d4b38351852",
				"width": 700,
				"height": 298,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/235-700-alpha.mp4",
				"size": 132639,
				"sha256":
					"ba597e3c6e33c8023aa18f9208e5be13d2ec76f6428d8a2762afcd01f6d58b31",
				"width": 700,
				"height": 298,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/235.mp4",
				"size": 67970,
				"sha256":
					"253bb2b3da95f5eee83e163999f20bc17ac2bbb8671158f3e0b72f5354ce7f80",
				"width": 350,
				"height": 148,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/34hou.mp4",
				"size": 73188,
				"sha256":
					"3762f06c35853412bf44bf9debf1404fdbaa2dbf0e1fcfc0b75a774dd2108c19",
				"width": 450,
				"height": 600,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/34alpha.mp4",
				"size": 30384,
				"sha256":
					"d5c6bbf3a2ec0e2a6dec0d7de8b811bf126ad552c4de8209e8bbb8399e9a3116",
				"width": 450,
				"height": 600,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/34-100.mp4",
				"size": 9771,
				"sha256":
					"ee782640c0d22e35b863a59e19af78a40c10312190ae73bbadfca1c112b61484",
				"width": 74,
				"height": 100,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/34-100-bolialpha.mp4",
				"size": 8207,
				"sha256":
					"82ef446d05bbc4ec51f80a705f58dec8fac184bbcdb9c896bb68708e3e3649ac",
				"width": 74,
				"height": 100,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/34qian.mp4",
				"size": 296750,
				"sha256":
					"c13edc5d02921bd2f07955915476b37eaada38f6b3237b4b38f17a0725fb0ba2",
				"width": 450,
				"height": 600,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/34alpha_0.mp4",
				"size": 209632,
				"sha256":
					"2e57fbf42d47905792ecde2fe68f9c852c3898e045402a5b2ed7d7ed3fdbc42f",
				"width": 450,
				"height": 600,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/34guang.mp4",
				"size": 56726,
				"sha256":
					"78bd530f5574280ccf30f26033fdb706cce6b4c40af03073770739b8649187d7",
				"width": 262,
				"height": 350,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/43hou.mp4",
				"size": 93287,
				"sha256":
					"a88729ff254887f7f513c6ee9ec9da3dc9c04829e2f54e31b1738da6a6d93a38",
				"width": 600,
				"height": 450,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/43alpha.mp4",
				"size": 36647,
				"sha256":
					"ff2f850f264f79793172c8d3cb6e3707482d4d1656e8ef9bec3ee784df570c6f",
				"width": 600,
				"height": 450,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/43-100.mp4",
				"size": 10208,
				"sha256":
					"c27b56b6c0424e0fbf05e94584ead17a54c88547cc88fce7a5ebdcd8daa2ca41",
				"width": 100,
				"height": 74,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/43-100-bolialpha.mp4",
				"size": 8979,
				"sha256":
					"e4e239fb98298d6e8e22f05cfd6714ce3ccafc429cf083d35a1f7dd25c67b10f",
				"width": 100,
				"height": 74,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/43qian.mp4",
				"size": 259492,
				"sha256":
					"dad382f661902770f501a9227672154c24c90a0bc665d17ee88a234026151043",
				"width": 600,
				"height": 450,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/43alpha_0.mp4",
				"size": 182068,
				"sha256":
					"1c7af60c4f3cafb62d2f794ba682dbd34b556750ead9f211958f2980d6e55bb1",
				"width": 600,
				"height": 450,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/43guang.mp4",
				"size": 86972,
				"sha256":
					"1a346ecd2cf8abc593eeb89728828fa6250aeeb77e4dbc9fe695c4abf7ab895a",
				"width": 350,
				"height": 262,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/58hou.mp4",
				"size": 83234,
				"sha256":
					"7a44d6cfb65b7b7524b3d42808d3b80ab6174cbee847dd5ee6efd44ae3db9144",
				"width": 276,
				"height": 600,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/58alpha.mp4",
				"size": 32751,
				"sha256":
					"224ef00aee1ff014c0b6f17ab30a0c3840929f16dcd6a0dcbb8e4c0a221fc1eb",
				"width": 276,
				"height": 600,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/58-100.mp4",
				"size": 7043,
				"sha256":
					"d61005c14f89a0295add4d51dfc9103c14305e9b1f8ab98812235251e9da28a9",
				"width": 46,
				"height": 100,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/58-100-bolialpha.mp4",
				"size": 6440,
				"sha256":
					"c132d32195556ffe7b059e97887f5a8214e398308e30be73c0b9b98b36004dd1",
				"width": 46,
				"height": 100,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/58qian.mp4",
				"size": 250062,
				"sha256":
					"54bb355320adf5d1e69d3592d84f702d346f082390e4826afc76f119f108b112",
				"width": 276,
				"height": 600,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/58alpha_0.mp4",
				"size": 210827,
				"sha256":
					"190c46881941a04c8a37929d31b936f79d28af34a871c1f315dc1b39b04c8840",
				"width": 276,
				"height": 600,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/58guang.mp4",
				"size": 50079,
				"sha256":
					"dcf7df9762dc60e0423b111693c54a3641710057cbd5a48110082d935e64bb04",
				"width": 162,
				"height": 350,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/916hou.mp4",
				"size": 100582,
				"sha256":
					"22a9d6de03f932dbeac53cbba95a697ed4dfabd730bdf789f9fa61e1d7e06b87",
				"width": 336,
				"height": 600,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/916alpha.mp4",
				"size": 34752,
				"sha256":
					"dff373c1e478bf0ae26352e4c9a70dee193f462e97c0ed3387a911a101417e86",
				"width": 336,
				"height": 600,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/916-100.mp4",
				"size": 8251,
				"sha256":
					"b215d1aa20c0a2472d554229c5ab9d377f99108b2aa8ef6110e274544a512475",
				"width": 56,
				"height": 100,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/916-100-.mp4",
				"size": 7189,
				"sha256":
					"dae6a8b5b46093be27c1bfa51a4fcbfa32d7e9185410a9c4109c876bfc93c0ae",
				"width": 56,
				"height": 100,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/916qian.mp4",
				"size": 273010,
				"sha256":
					"339e1d674fba558ee0de4a8cbb96041d329f535f12f9150f0f389c8e618d85f9",
				"width": 336,
				"height": 600,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/916alpha_0.mp4",
				"size": 214976,
				"sha256":
					"230981e724dbc79eafefd3bacdb3845670c25a44fdbd5e696dc13b22375aa66d",
				"width": 336,
				"height": 600,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/916guang.mp4",
				"size": 58611,
				"sha256":
					"6b47e420cdb6e8b652983962240c87613e6b98b6244dd9118707143ab969a44f",
				"width": 196,
				"height": 350,
				"frames": 75,
				"fps": 30.0,
				"packed": false,
			},
		],
	},
] as const;
