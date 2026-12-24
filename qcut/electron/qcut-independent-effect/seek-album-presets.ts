export const SEEK_ALBUM_PRESETS = [
	{
		"family": "seek",
		"kind": "backlight-focus",
		"effectId": "7399493897488977186",
		"name": "逆光对焦",
		"resourceId": "6992032047959118344",
		"packageHash": "03ab8efe790f6ab7854c02e3a40c2cb3",
		"category": "39547",
		"vip": false,
		"slider": "effects_adjust_soft",
		"defaultValue": 0.7,
		"secondarySlider": "effects_adjust_speed",
		"secondaryDefault": 0.33,
		"extraControls": [
			{
				"key": "effects_adjust_blur",
				"defaultValue": 0.33,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/7056d2f4d4c2b847d6488f1ec1605953/shaderGLES/213e27b929b21d768777e304455e0bb7.frag",
			"size": 1931,
			"sha256":
				"5dbf70ea155c005072603ee423a9fce0d17bb52c9cbe40760a046b8c1951cde1",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/deb64656ce81a916bef61166b16b3082/shaderGLES/ba40f0029e41123f2e35fddbdf1e15ff.frag",
				"size": 1557,
				"sha256":
					"bcc5e9774de2e363a6dce78b720c704b5370fd6c1350d0d7a5eb0894f877dc33",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/05c38bcbfb968ae579d9b99b2ef64be2/shaderGLES/c4b727fb8b116899d7d176af7283f953.frag",
				"size": 1750,
				"sha256":
					"67e1e29e979036b7a2b5b53a3ce30316fd685084b1e640d6ea630c2d1c4f6ab2",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/92ed38f8b21457b98c80b42cbad73602/shaderGLES/711861bb1a6370878e6e81a2247a6f8e.frag",
				"size": 883,
				"sha256":
					"bdaf2cf7d5cf256e4a92d732e02f7efdff1c21307ec12680318b2458553d1332",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/e47d88258a33f82e3bf87aab0b10b8a3/shaderGLES/c930201ac629a2b03c1c3c09448b9077.frag",
				"size": 883,
				"sha256":
					"bdaf2cf7d5cf256e4a92d732e02f7efdff1c21307ec12680318b2458553d1332",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/b94432be44ddb6862fb4fe39e07fab02/shaderGLES/3871994cec3a4ab7f13ce3afc4524aa8.frag",
				"size": 13547,
				"sha256":
					"10126ea388b782b4e047c1bf7d7306c351198554afee16530a81ed9d42e5aa5e",
			},
		],
		"textures": [],
		"streams": [
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/seq/CL",
						"prefix": "CL",
						"frames": 91,
						"width": 500,
						"height": 281,
						"size": 2872767,
						"sha256":
							"60b96a87285588970c51f076a5a4fa97ef8e7299ed55a746dce7c3b8291cbd91",
						"digits": 3,
					},
				],
				"hold": true,
			},
		],
	},
	{
		"family": "seek",
		"kind": "bullet-hit",
		"effectId": "7399497357248744739",
		"name": "中枪了",
		"resourceId": "6950894972291781127",
		"packageHash": "323e799386c7952bf87a6a0c9d79bf17",
		"category": "27966",
		"vip": false,
		"slider": "",
		"defaultValue": 0,
		"fragment": {
			"file": "AmazingFeature/xshader/fshader.frag",
			"size": 378,
			"sha256":
				"161efa960b802ca8f063c9ecc3b82e9ffb37b906c44cb8df40a8145bbd1f9378",
		},
		"stages": [
			{
				"file": "AmazingFeature/xshader/pass6.frag",
				"size": 1328,
				"sha256":
					"076ba8ad462e7d4cd15b5c90f5a24b0315b29d7abad3ae7f63b6434e01022c89",
			},
			{
				"file": "AmazingFeature/xshader/gles2_sprite2d_alpha.frag",
				"size": 696,
				"sha256":
					"5d04b9743dec196106bb8a8a87d5cd0c3aa240c8e7035b9a5b9ac38190c6af8d",
			},
			{
				"file": "AmazingFeature/xshader/quad.frag",
				"size": 347,
				"sha256":
					"2843c5939b00806705b12258511d5620036c82bf07e0786251b9f7374c8df7e6",
			},
		],
		"textures": [
			{
				"name": "filter.png",
				"file": "AmazingFeature/image/filter.png",
				"size": 203005,
				"sha256":
					"b49309b65b955e73be62d38a44a2ca449838255d8747b1627ec02c157a741d0c",
				"width": 512,
				"height": 512,
			},
		],
		"streams": [
			{
				"fps": 16,
				"hold": true,
				"strips": [
					{
						"directory": "AmazingFeature/seq/danheng_2",
						"prefix": "danheng_",
						"frames": 33,
						"width": 306,
						"height": 191,
						"size": 1511733,
						"sha256":
							"cdc669f87f68bca2819bde17aa9e87f1acd0fbf17a5ee2e128c2c50759007396",
						"digits": 3,
					},
				],
			},
			{
				"fps": 16,
				"hold": true,
				"strips": [
					{
						"directory": "AmazingFeature/seq/xuetiao_2",
						"prefix": "xuetiao_",
						"frames": 33,
						"width": 496,
						"height": 70,
						"size": 228118,
						"sha256":
							"d92a0ef78b218d134b20b1174cac964cf72a8990cc33037d2c2b6b46e68d995c",
						"digits": 3,
					},
				],
			},
		],
	},
	{
		"family": "seek",
		"kind": "summer-bubbles",
		"effectId": "7399491670967864628",
		"name": "夏日泡泡 II",
		"resourceId": "7104612355920630279",
		"packageHash": "0a54a16bf3a494ebeb0122b7251a8f6a",
		"category": "7729",
		"vip": true,
		"slider": "effects_adjust_background_animation",
		"defaultValue": 1,
		"secondarySlider": "effects_adjust_filter",
		"secondaryDefault": 1,
		"extraControls": [
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 0.15,
			},
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.3361999988555908,
			},
		],
		"fragment": {
			"file": "AmazingFeature/prefabs/KN1_AmazingFeature/xshader/size.frag",
			"size": 1565,
			"sha256":
				"31516a8b6c930cfede0656c7c1d9002bbbdb09ede4dca28bc55978641c8e4261",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/prefabs/KN1_AmazingFeature/xshader/convolute.frag",
				"size": 805,
				"sha256":
					"577823dec1f065d312b83b9b1a0f2446abaf28a4588acd78bc8ce5c652ad7475",
			},
			{
				"file":
					"AmazingFeature/prefabs/KN1_AmazingFeature/xshader/interlaced.frag",
				"size": 2236,
				"sha256":
					"30dfe3fd0ef72c7584779260572505e7e0cec8310015e90f4c1facd0d5e48557",
			},
			{
				"file": "AmazingFeature/prefabs/KN1_AmazingFeature/xshader/shift.frag",
				"size": 2515,
				"sha256":
					"b43c5b02c9c69d62779e9c890822b4e5ba6d5d10ee9ed860b06fcbd13b88852e",
			},
			{
				"file": "AmazingFeature/prefabs/KN1_AmazingFeature/xshader/noise.frag",
				"size": 1508,
				"sha256":
					"621e35f50042bc9dc32764d508095f5ddd8cd991d3bbeece16c0dccf0396f4f8",
			},
			{
				"file":
					"AmazingFeature/prefabs/paopao_AmazingFeature/xshader/seqBlend.frag",
				"size": 12998,
				"sha256":
					"0ae2b40c529d906c8fb938cc3cd5754e38a175e1b8d9b695aebe4596c199d87f",
			},
		],
		"textures": [
			{
				"name": "filter.png",
				"file": "AmazingFeature/prefabs/KN1_AmazingFeature/image/filter.png",
				"size": 255702,
				"sha256":
					"8a1a9b6b300482a234205ab2a58bd85c261cda27eb0d5a3672a0d02e74877ba9",
				"width": 512,
				"height": 512,
			},
		],
		"streams": [
			{
				"fps": 25,
				"strips": [
					{
						"directory": "AmazingFeature/seq/pp",
						"prefix": "pp_",
						"frames": 126,
						"width": 540,
						"height": 960,
						"size": 5794394,
						"sha256":
							"478b4230fa3a9b00816e8d8922d6870b06064b0f3bed4c831cc189906d5f665c",
						"digits": 2,
					},
				],
			},
		],
	},
	{
		"family": "seek",
		"kind": "seagull-camera",
		"effectId": "7399495163204111616",
		"name": "海鸥DC",
		"resourceId": "7051853636548170271",
		"packageHash": "4c9e07ab38a2cb0d2801c2ae9364bf50",
		"category": "39264",
		"vip": true,
		"slider": "effects_adjust_filter",
		"defaultValue": 1,
		"secondarySlider": "effects_adjust_sharpen",
		"secondaryDefault": 1,
		"extraControls": [
			{
				"key": "effects_adjust_texture",
				"defaultValue": 0.7,
			},
			{
				"key": "effects_adjust_blur",
				"defaultValue": 1,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/f5d5a70c194ac6756bc56ff17de24cf3/shaderGLES/968f44e81e81531ea8d676b6d99905c3.frag",
			"size": 1329,
			"sha256":
				"9be7acbe7647371b83ea9c8897e7971a9451a897c2483e05fbbe60748c825144",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/0365ffc40624e897c77eaab1c3400274/shaderGLES/c663e694f7105f9e35382a32a66ce2dc.frag",
				"size": 1647,
				"sha256":
					"67d71a9a25030000ca43cc20ad68d6b2742f747dfa473215c3b9438f9fe9d3a4",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/c7cf579d23eecba97059e510d5b733d6/shaderGLES/fcd71266d367c57947acd563f075fd5c.frag",
				"size": 1648,
				"sha256":
					"49e62b249931af70127d2be130124d956bfd514f217569cec7b2ceb22a226549",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/bf987b8059cea593b4444faef6c58205/shaderGLES/3f056c8535c99920d814c5cc91a104e1.frag",
				"size": 1507,
				"sha256":
					"82035145f78c4c68ca6ab6e27be2b54f2255a0c60a20c6470883d9ec7d7d3a03",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/a28ae43495540f6a875bb90e8586f758/shaderGLES/7affaf205cf1993251d0cfb7313261f7.frag",
				"size": 1986,
				"sha256":
					"6482c9d94fa7f4ab697ec17bbb820178048f226e9637d5ffc6011c8929b44baf",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/f64ebe6f0c12a50a9abaceb886d5f7a7/shaderGLES/1ddd2395bff3ab5d766bc42791aac316.frag",
				"size": 12525,
				"sha256":
					"5acc615d9b20312364226d04e6da8c958c88adc7638756bb5b07ae180ff5696a",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/d099fa0ef003a9227c3889cf2d2e829c/shaderGLES/23e49456136425c49ab89b9b772d78ab.frag",
				"size": 13573,
				"sha256":
					"30019eb4e167d9a662dcef9cba4734fe33d0c5161758f553984c9f01f2226c44",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/8b3bff0c9eaf70e340f00810c9905fab/shaderGLES/869e44bc7443d5acaa8b90169ddbc87b.frag",
				"size": 13137,
				"sha256":
					"c0d0c5ce55c844326232e7865899923572dd7cfbcfa1560f315c5101e0f18473",
			},
		],
		"textures": [
			{
				"name": "filter.png",
				"file": "AmazingFeature/image/filter.png",
				"size": 175310,
				"sha256":
					"22e99424a0d46d13a361b6f09dfb181cddc95ce4f164869d2abe36b93be35c1a",
				"width": 512,
				"height": 512,
			},
			{
				"name": "qian.png",
				"file": "AmazingFeature/seq/qian/qian.png",
				"size": 424063,
				"sha256":
					"f0b9b01a777af32e36be710f71dad552fa573bea1513ff8cd719f68c22cb812a",
				"width": 400,
				"height": 533,
			},
			{
				"name": "11.png",
				"file": "AmazingFeature/image/11.png",
				"size": 34644,
				"sha256":
					"8ea31941bf541073f087c18a3a5951ac3b5b48394ac2577cf16b8ac6bf91ab55",
				"width": 600,
				"height": 600,
			},
			{
				"name": "34.png",
				"file": "AmazingFeature/image/34.png",
				"size": 23716,
				"sha256":
					"8fed8efb8bbe768b149233c7cf667055a147383bdd315b8d40c72a8d7c264d80",
				"width": 450,
				"height": 600,
			},
			{
				"name": "43.png",
				"file": "AmazingFeature/image/43.png",
				"size": 23690,
				"sha256":
					"53c88d9c408245cb2e375ae29ca8ea98d863a5cc684fa6a2dff21a3d6fdb5967",
				"width": 600,
				"height": 450,
			},
			{
				"name": "916.png",
				"file": "AmazingFeature/image/916.png",
				"size": 33218,
				"sha256":
					"2b2546159a46ee85ba0009092237f3508bb66f9aac3d0368bcd75d8b60ecbc1b",
				"width": 500,
				"height": 889,
			},
			{
				"name": "169.png",
				"file": "AmazingFeature/image/169.png",
				"size": 27571,
				"sha256":
					"a4ec052d5db790f414c07c38e9cd19f7987025a2b36bdbb6eaf33de2657b3610",
				"width": 800,
				"height": 450,
			},
			{
				"name": "2351.png",
				"file": "AmazingFeature/image/2351.png",
				"size": 18015,
				"sha256":
					"f5b68043afd850a59f382b50e946263411f8eadfaf871e139e85a1dbbfadfbee",
				"width": 800,
				"height": 340,
			},
		],
		"streams": [
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/seq/a",
						"prefix": "a",
						"frames": 31,
						"width": 150,
						"height": 150,
						"size": 320333,
						"sha256":
							"c98ae94eeda9d7e9bee6d1f1f47587dbb5a0b94949cbac86e1d660e806b0e66f",
					},
				],
			},
		],
	},
] as const;
