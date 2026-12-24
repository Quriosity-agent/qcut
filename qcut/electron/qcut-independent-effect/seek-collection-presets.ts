export const SEEK_COLLECTION_PRESETS = [
	{
		"family": "seek",
		"kind": "analog-dv",
		"effectId": "7399496598008433955",
		"name": "老式DV",
		"resourceId": "7026261220961292807",
		"packageHash": "166f1b7f34a93a2d723565181d1f6250",
		"category": "39264",
		"vip": true,
		"slider": "effects_adjust_filter",
		"defaultValue": 1,
		"secondarySlider": "effects_adjust_sharpen",
		"secondaryDefault": 0.63,
		"extraControls": [
			{
				"key": "effects_adjust_noise",
				"defaultValue": 0.3,
			},
		],
		"fragment": {
			"file":
				"amazingfeature/Library/ShaderData/153a3d5575d6b6c74f8dd8b8764fb93c/shaderGLES/c900d9fb792b92aca711b3728629828b.frag",
			"size": 1436,
			"sha256":
				"81a22d1ff1f3529686d0672323bb9e286d82b70204d803a2a818da65026e8a02",
		},
		"stages": [
			{
				"file":
					"amazingfeature/Library/ShaderData/f87451aa96ad01cf83fd13ace08be8d2/shaderGLES/70629cbdca050bdaf61e5591b0fc570a.frag",
				"size": 1202,
				"sha256":
					"077f4d4954177c9888911204471f9a47274cc8e529101ee036197f3f29525751",
			},
			{
				"file":
					"amazingfeature/Library/ShaderData/6b85e5ff345b95e3a06f4d62cac622f6/shaderGLES/e64cb96ee82d77ea9ce3c5daaf180bdf.frag",
				"size": 1417,
				"sha256":
					"a54e6be2c985ebc975942621fb3cb84df4853e35de3efbc65301bc128ce98aeb",
			},
			{
				"file":
					"amazingfeature/Library/ShaderData/3a8a8ffa3662d8d12a33989e2acf87a9/shaderGLES/cfa259931d554bbcc32a781eaf0f8eae.frag",
				"size": 519,
				"sha256":
					"787d9712df34e8df73e39cd54441e8d30320a2b9b901e642fcd06ca7a20f725d",
			},
			{
				"file":
					"amazingfeature/Library/ShaderData/6296423d7822dabf76ebf80cc2755f81/shaderGLES/cbff30fac69e3c1cff5eca4b5bbe94be.frag",
				"size": 553,
				"sha256":
					"8a8de8425ccdbd132520b104fe0e2400eb4e221f52485937cfad784e5c63411e",
			},
			{
				"file":
					"amazingfeature/Library/ShaderData/fd493b9fce15b30a8c4499a5c57627af/shaderGLES/1893953eeb2a35a7c6accac08b81914b.frag",
				"size": 2329,
				"sha256":
					"a83adbcaec54f52a05a1292433992e8cd7b922efc00eb7e7ea88c31ff9652438",
			},
			{
				"file":
					"amazingfeature/Library/ShaderData/9528c8611ec5ed4cb298c381636c29c3/shaderGLES/53706bc96f3acb49b36c3301cbf053d1.frag",
				"size": 1075,
				"sha256":
					"7818ef76cd239df20cb0fe563c1b768746a386205eec765bdcf79689ee20e8a5",
			},
			{
				"file":
					"amazingfeature/Library/ShaderData/6e4a7882b74b3ed180e40e3b76e5112e/shaderGLES/de9f1828b5255473629b004d35903fd1.frag",
				"size": 2231,
				"sha256":
					"1f6f9c72f9cb13d80b1d443c6b875e56685a548dc0009c2f24656869a0bbdbe2",
			},
		],
		"textures": [
			{
				"name": "filter.png",
				"file": "amazingfeature/texture/filter.png",
				"size": 290359,
				"sha256":
					"b96238794f27762726d4bea86e8a8b3662e2c0c9e2f597615ee8ea93eb8d58a8",
				"width": 512,
				"height": 512,
			},
			{
				"name": "timestamp.png",
				"file": "amazingfeature/image/timestamp.png",
				"size": 6193,
				"sha256":
					"454e27836db678362151327f4a37012bd1d91ddcc2984796871f3187d00f222b",
				"width": 322,
				"height": 44,
			},
			{
				"name": "play.png",
				"file": "amazingfeature/image/play.png",
				"size": 14344,
				"sha256":
					"feadc2d681f6d01efbbb976528ebcd11ca08c4bbb80b458b4e2208bd74f37a2f",
				"width": 297,
				"height": 77,
			},
		],
		"streams": [
			{
				"fps": 30,
				"strips": [
					{
						"directory": "amazingfeature/seq/DV_3",
						"prefix": "DV",
						"frames": 20,
						"width": 3,
						"height": 535,
						"size": 120761,
						"sha256":
							"2baf019abca4b33811496316c724f80c70141b2b3b65f1ef597b0f8a07b38f84",
						"digits": 3,
					},
				],
			},
			{
				"fps": 30,
				"strips": [
					{
						"directory": "amazingfeature/seq/DV_2",
						"prefix": "DV",
						"frames": 20,
						"width": 2,
						"height": 708,
						"size": 94927,
						"sha256":
							"d2cf0daa34ed93e0de89f4896d88e534f75f954ac15c88360df922d55f2c077f",
						"digits": 3,
						"startIndex": 61,
					},
				],
			},
		],
	},
	{
		"family": "seek",
		"kind": "moving-window",
		"effectId": "7399495990249524480",
		"name": "车窗 III",
		"resourceId": "7127191993872028197",
		"packageHash": "cdb12e849003ac4c034f45c3e466f758",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_filter",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.6,
		"fragment": {
			"file": "AmazingFeature/xshader/filter.frag",
			"size": 903,
			"sha256":
				"f5aa354ecc1c56746503e5b1eeced92f5712b750f1474b91ae287ef88f481b33",
		},
		"stages": [
			{
				"file": "AmazingFeature/xshader/gs3.frag",
				"size": 756,
				"sha256":
					"bf6c12feccc810e3fdca05a2fbd34af3fe5e921692e94c5517e815f7d01825b0",
			},
			{
				"file": "AmazingFeature/xshader/sprite.frag",
				"size": 172,
				"sha256":
					"b00f70b1992f5b1891076db28ea2bf4c8a9f32a2d18da59391816f030088147d",
			},
		],
		"textures": [
			{
				"name": "filter.png",
				"file": "AmazingFeature/image/filter.png",
				"size": 327176,
				"sha256":
					"a535bea99f97f7597cb01b96994ed858fd8c21201d6b5a68e096e967be6364fd",
				"width": 512,
				"height": 512,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/SeekModeScript.lua",
			"size": 52768,
			"sha256":
				"3b36a00d44578e36be75957b2eef3e8ee2d9cfbff3ecb4f960e1e0ecfbcb461c",
		},
		"streams": [
			{
				"fps": 1,
				"strips": [
					{
						"directory": "AmazingFeature/seq/window",
						"prefix": "window_",
						"frames": 1,
						"width": 720,
						"height": 720,
						"size": 327940,
						"sha256":
							"66bacebddd2d0fb2415747b893fcba42a1e9a9487aa79e4374b5db385e9722b3",
						"digits": 3,
						"startIndex": 2,
					},
					{
						"directory": "AmazingFeature/seq/window",
						"prefix": "window_",
						"frames": 1,
						"width": 720,
						"height": 960,
						"size": 709992,
						"sha256":
							"6c41f4f5f10f6f2e820baadb9f89dda1626d6707c0506f8a2f8196ec3a87a0ca",
						"digits": 3,
						"startIndex": 1,
					},
					{
						"directory": "AmazingFeature/seq/window",
						"prefix": "window_",
						"frames": 1,
						"width": 960,
						"height": 720,
						"size": 700223,
						"sha256":
							"2156f711b552b37261e09748e663e49be150984fec3a1caaf49a27ec851173e0",
						"digits": 3,
						"startIndex": 3,
					},
					{
						"directory": "AmazingFeature/seq/window",
						"prefix": "window_",
						"frames": 1,
						"width": 720,
						"height": 1280,
						"size": 853349,
						"sha256":
							"f8cad870654a250f7dd3ffc270fd7e727352a258fbe5b16209870dd51d9d8cac",
						"digits": 3,
					},
					{
						"directory": "AmazingFeature/seq/window",
						"prefix": "window_",
						"frames": 1,
						"width": 1280,
						"height": 720,
						"size": 863152,
						"sha256":
							"b28f5b195396715ee78ced1fe758b8ded651f36774dddae15dd915fbe7990516",
						"digits": 3,
						"startIndex": 4,
					},
				],
			},
		],
	},
	{
		"family": "seek",
		"kind": "flash-lamp",
		"effectId": "7399492699331530019",
		"name": "闪光灯 Ⅰ",
		"resourceId": "6844432942563856904",
		"packageHash": "b2a83d0284d3c8d5c6a58ab7dec54591",
		"category": "7730",
		"vip": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/494da71d8623df212b0ebe821e97d3b6/shaderGLES/ada831b1d1961dffbfd799d4da43d6f0.frag",
			"size": 904,
			"sha256":
				"b4f80cf47f8c6f9b9641dc56a96abc257c2e90ce7121fc0923f39f470644efec",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/a996eddacf92b552e331b3e417bf8c8e/shaderGLES/7a36e8db870a03cb47425b2eeacfa07c.frag",
				"size": 904,
				"sha256":
					"b4f80cf47f8c6f9b9641dc56a96abc257c2e90ce7121fc0923f39f470644efec",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/a194e9788b7ff4b8589ffea24d964453/shaderGLES/278fb63b1fd2f44fa080ce21969366ab.frag",
				"size": 536,
				"sha256":
					"c5a9e8647aa77a3c52f9e71cd5809a64403ed5cb444911027333b4a37713af99",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/674417c493d028f963c9320c30d989df/shaderGLES/777905d15d2d8df141c5046f83053318.frag",
				"size": 1302,
				"sha256":
					"234d0ffc65db5e43172b3223a1b7422f6008cafda9d3ad8aacb5d305c9bb886f",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/588a8504d1c0954800e412544f637ad4/shaderGLES/b7e6282e13c53a15f03907011b658512.frag",
				"size": 8877,
				"sha256":
					"5f3dc7ab1eebce63a6d6cb38945f35a1ad1ca72ea6b94c73c50a1ce72cf8a19c",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/8c76af96694e8cdeb5af1879a2230b79/shaderGLES/dbf38a32c784fb1dac1424d375f5f410.frag",
				"size": 8837,
				"sha256":
					"c8fc2406bf9b6e0e4f15bf8d94160ec6ed12704234adc1135c3c1a37ecf2cb3b",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/9fc5db2c29cfea1bec10f62c584d5ad5/shaderGLES/f15287c687ba3cf64048879031dad25f.frag",
				"size": 14705,
				"sha256":
					"050f458193f9d6a9fe25e52b1a38c15465f361fe039427803ebcb0f62c97b7fd",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/b1b4895a44492634ee0901ede752febd/shaderGLES/3ed07a515ead26fcb058e4a33f9387a0.frag",
				"size": 243,
				"sha256":
					"1daa75c007305b9dd9142067d6d97db6c694d69367b6c8d672c96778eb64ba26",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/a996eddacf92b552e331b3e417bf8c8e/shaderGLES/7a36e8db870a03cb47425b2eeacfa07c.vert",
				"sha256":
					"8b6ce6e8e358ff2f26b2949725e455c74923f42b4437193c5e2beccc49f4912a",
				"size": 923,
			},
		],
		"textures": [
			{
				"name": "filter.png",
				"file": "AmazingFeature/image/filter.png",
				"size": 369069,
				"sha256":
					"d0191398127ddc7545081e4bdb59eb97a580fd601f1091f046fb6f7a1cc368ba",
				"width": 512,
				"height": 512,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/SeekModeScript.lua",
			"size": 5755,
			"sha256":
				"21b1326ca868288caefa1a730a00aa18586c6f324864471c4064323596c81d68",
		},
		"streams": [
			{
				"fps": 16,
				"strips": [
					{
						"directory": "AmazingFeature/image",
						"prefix": "a",
						"frames": 9,
						"width": 360,
						"height": 640,
						"size": 100193,
						"sha256":
							"3cdb03cb36108a1d2557d79bc0faa876c38b86e6f65ca76694940dc8cf5b65e4",
						"fileNumbers": [0, 11, 12, 13, 14, 15, 16, 17, 18],
					},
				],
			},
			{
				"fps": 16,
				"strips": [
					{
						"directory": "AmazingFeature/image",
						"prefix": "a",
						"frames": 4,
						"width": 360,
						"height": 640,
						"size": 38625,
						"sha256":
							"5a6f96d7506213cb4d028b35ad9d51a573238c13efbcdcf75a7d6dd30ed100e8",
						"fileNumbers": [0, 8, 9, 10],
					},
				],
			},
			{
				"fps": 16,
				"strips": [
					{
						"directory": "AmazingFeature/image",
						"prefix": "a",
						"frames": 8,
						"width": 360,
						"height": 640,
						"size": 178222,
						"sha256":
							"4d279ce42751330ffd1adedebdcb5fe129c085c156a79e5133a17282f1ab127a",
						"fileNumbers": [0, 1, 2, 3, 4, 5, 6, 7],
					},
				],
			},
		],
	},
	{
		"family": "seek",
		"kind": "film-five",
		"effectId": "7399495213309381940",
		"name": "胶片V",
		"resourceId": "7151967279817691662",
		"packageHash": "6924b737c737704c7e2113fc6271cb0b",
		"category": "7731",
		"vip": true,
		"slider": "effects_adjust_intensity",
		"defaultValue": 1,
		"secondarySlider": "effects_adjust_speed",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_filter",
				"defaultValue": 0.8,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/4cd680b6feb4d011de01859a2fec8003/shaderGLES/ff79d12dd27ba2c8a5f504f1df79f138.frag",
			"size": 130,
			"sha256":
				"cba589f6370494e4c3f98c1ba4328ab000d74293315100c01c2b112623753e48",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/396fd1ddd018e39f0825a3fedb2cfbc9/shaderGLES/5a53b5309fe66a3239d8e732d70db64e.frag",
				"size": 1349,
				"sha256":
					"e050daff5491bed68236c73f4b71df883e837611a63a7dfa1b180140c63a5e60",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/fa98d6322c4e64b8d284ba7236f509c2/shaderGLES/d89f0f78f6d85e7a91229b4b975718fa.frag",
				"size": 882,
				"sha256":
					"7dd28665a49a766b34e2886a1a4d30eafb9064dae1f6f34f24ab5d71b108d329",
			},
			{
				"file":
					"AmazingFeature_filter/Library/ShaderData/0de59bea7002411ad093980da660a1da/shaderGLES/7f4b97c4e3009f121bb4607d219fda17.frag",
				"size": 900,
				"sha256":
					"d9ab0cd54fcd9f802e2644c4cbd6e4e075c6079ceb51f4fd1a51919bc2fca01b",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/4cd680b6feb4d011de01859a2fec8003/shaderGLES/ff79d12dd27ba2c8a5f504f1df79f138.vert",
				"sha256":
					"9d11629fd248bd514005870c262fcb1c7cc06d245351eff24cbcf5459f65bdf4",
				"size": 501,
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/396fd1ddd018e39f0825a3fedb2cfbc9/shaderGLES/5a53b5309fe66a3239d8e732d70db64e.vert",
				"sha256":
					"efc853ec09e4b058dab1d6943256b92ada581615517454f63633f1c514b2ef2e",
				"size": 1222,
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/fa98d6322c4e64b8d284ba7236f509c2/shaderGLES/d89f0f78f6d85e7a91229b4b975718fa.vert",
				"sha256":
					"947c8f970fecfec980221ecd24ed2e64eb1fbc1e6dc81410db621bb08b89de08",
				"size": 1594,
			},
		],
		"textures": [
			{
				"name": "filter.png",
				"file": "AmazingFeature_filter/image/filter.png",
				"size": 254630,
				"sha256":
					"6d1c221b16a802bb9cd95bf0ea9843be20bd776b6c297ec090d58358b8f050bf",
				"width": 512,
				"height": 512,
			},
		],
		"streams": [
			{
				"fps": 16,
				"strips": [
					{
						"directory": "AmazingFeature/seq/spot1",
						"prefix": "spot1_",
						"frames": 32,
						"width": 300,
						"height": 400,
						"size": 85969,
						"sha256":
							"7e15e36fa22470a396674e5b4b8c656457c2d07341d581b4c06f707a2cc1ac12",
					},
				],
			},
			{
				"fps": 16,
				"strips": [
					{
						"directory": "AmazingFeature/seq/spot2",
						"prefix": "spot2_",
						"frames": 32,
						"width": 300,
						"height": 400,
						"size": 368696,
						"sha256":
							"3929c7a5f1b7b7a818581213e9c74c6f2f7f70656094860354b61258c536dacc",
					},
				],
			},
			{
				"fps": 16,
				"strips": [
					{
						"directory": "AmazingFeature/seq/fg1",
						"prefix": "fg1_",
						"frames": 32,
						"width": 675,
						"height": 115,
						"size": 909100,
						"sha256":
							"c474f128bbff5a59ea69eeeeb6da0582b851efbe3ce5186625e39776baa8a578",
					},
				],
			},
			{
				"fps": 16,
				"strips": [
					{
						"directory": "AmazingFeature/seq/fg2",
						"prefix": "fg2_",
						"frames": 32,
						"width": 31,
						"height": 900,
						"size": 535170,
						"sha256":
							"287ff02de7204d0145f0edb06093ee3ba95a259d9490e7f5704ddb65e4e530b7",
					},
				],
			},
			{
				"fps": 1,
				"strips": [
					{
						"directory": "AmazingFeature/seq/frame",
						"prefix": "frame_",
						"frames": 1,
						"width": 504,
						"height": 1280,
						"size": 110703,
						"sha256":
							"d791a6488b1e225bae5ffa94ff1a100ade2a2f18ac5ebea3e0dac88c3dc58327",
						"digits": 3,
						"startIndex": 2,
					},
					{
						"directory": "AmazingFeature/seq/frame",
						"prefix": "frame_",
						"frames": 1,
						"width": 396,
						"height": 1280,
						"size": 85197,
						"sha256":
							"3363086cfee684edb463abe70bc04e5f2744d2a132cb816c91f6bb1a7acc3903",
						"digits": 3,
						"startIndex": 1,
					},
					{
						"directory": "AmazingFeature/seq/frame",
						"prefix": "frame_",
						"frames": 1,
						"width": 1280,
						"height": 396,
						"size": 47471,
						"sha256":
							"2dead16c75dba6648a777aaea597bfd2035b32880847d9aed5c3b8376be3bc5f",
						"digits": 3,
						"startIndex": 3,
					},
					{
						"directory": "AmazingFeature/seq/frame",
						"prefix": "frame_",
						"frames": 1,
						"width": 318,
						"height": 1280,
						"size": 86705,
						"sha256":
							"580228ce7ce7c400c2e5a82cf13d6e792cf95c43d5ca8faeadc46bf84d81d386",
						"digits": 3,
					},
					{
						"directory": "AmazingFeature/seq/frame",
						"prefix": "frame_",
						"frames": 1,
						"width": 1280,
						"height": 318,
						"size": 65801,
						"sha256":
							"86e1779edd1d7fa5794518b2616df6621c936192424761f6ee6929949ed97142",
						"digits": 3,
						"startIndex": 4,
					},
				],
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/src/Profiles.lua",
			"size": 7348,
			"sha256":
				"af3f23761d1239c7963ef7d7b8baee70a84414fb921ad33604b601a898cfc94a",
		},
	},
] as const;
