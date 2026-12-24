export const LAYER_SHINE_PRESETS = [
	{
		family: "seek",
		kind: "color-lights",
		effectId: "7650753824029805848",
		name: "彩色光点",
		resourceId: "7650753824029805848",
		packageHash: "7e1ccc0b204ae9d67478e0166f6dac8a",
		category: "39654",
		vip: true,
		slider: "effects_adjust_speed",
		defaultValue: 0.33333333333333,
		secondarySlider: "effects_adjust_soft",
		secondaryDefault: 0.5,
		extraControls: [
			{
				key: "effects_adjust_intensity",
				defaultValue: 0.5,
			},
		],
		fragment: {
			file: "AmazingFeature/effects/LumiSoftGlow/xshader/shaderLib/shaderGLES/b7dd94c79e88030e9e7a71fc42b92d17.frag",
			size: 3017,
			sha256:
				"25dd62452063b1724f8c066f24de03feebef82f7c5ef1d49e3c129fa48e799eb",
		},
		stages: [
			{
				file: "AmazingFeature/effects/LumiSoftGlow/xshader/shaderLib/shaderGLES/0c8060323b87d6925c803844c07aa00c.frag",
				size: 1346,
				sha256:
					"56030a38f6dfe5cb1af158aaf2c407a8563da7fad3c16ed7ec5bd9ece2426c00",
			},
			{
				file: "AmazingFeature/effects/LumiSoftGlow/xshader/shaderLib/shaderGLES/90bd4522df84fe599ccf0f28bf33c613.frag",
				size: 1499,
				sha256:
					"a728d86ad82788903bfcd915bb2f1475f8468e8b3bef5f18541f7e00a3b3af4f",
			},
			{
				file: "AmazingFeature/effects/LumiSoftGlow/xshader/shaderLib/shaderGLES/2330c4862f21d11128f50efd5c826885.frag",
				size: 881,
				sha256:
					"5f41893d1138b247aa1d56da712debdb3700a4fe1a325df5fba385b241b63336",
			},
			{
				file: "AmazingFeature/effects/LumiBokehBlur/xshader/shaderLib/shaderGLES/e59110e6ddde61cf6155d558258ba1be.frag",
				size: 1089,
				sha256:
					"f8893a6b6c00f88703605f7703b7c0d84304ea715158058775f3f42a5e6e386a",
			},
			{
				file: "AmazingFeature/effects/LumiBokehBlur/xshader/shaderLib/shaderGLES/19a1f32b0e9dc0a9b2bb21c7d904b4d2.frag",
				size: 2705,
				sha256:
					"68e594b7f5fb4eed26c471d9f05626d7fcb4a66af844640ec43a8603d7226d01",
			},
			{
				file: "AmazingFeature/effects/LumiBokehBlur/xshader/shaderLib/shaderGLES/868e1e61a1297466576af58f026175ed.frag",
				size: 2311,
				sha256:
					"b80cad16298b60515182e6301bdd3afbb90f37028e28933fce242a84dbfb018d",
			},
			{
				file: "AmazingFeature/effects/LumiBokehBlur/xshader/shaderLib/shaderGLES/103fe4fa2cd41b88b7928e3c1e99a21c.frag",
				size: 171,
				sha256:
					"1e8215c1e197daa5b1dfbee6c8c3a258a927a98a038a8fe47ed8d7a26b6ebbd7",
			},
		],
		textures: [
			{
				name: "noise.png",
				file: "AmazingFeature/effects/LumiBokehBlur/image/noise.png",
				size: 38820,
				sha256:
					"c5acc5c9ce78a26fe24cf4bcc7b53022cd7724cf8b3b8954091ed90b626c6d50",
				width: 256,
				height: 256,
			},
			{
				name: "darkFilter.png",
				file: "AmazingFeature/effects/LumiBokehBlur/image/darkFilter.png",
				size: 2422,
				sha256:
					"cc6a9ef21a9896a271f99dd9dc16af6fd146b9d0f4b45d6451d63b81f1002910",
				width: 512,
				height: 512,
			},
		],
		animation: {
			file: "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			size: 8681,
			sha256:
				"cc3cbacfe8996e0bff2c738594f5736b079daa66b8fee7ae9142cd6b603141a4",
		},
		streams: [
			{
				fps: 30,
				strips: [
					{
						directory: "AmazingFeature/resource/seq/01",
						prefix: "01_",
						frames: 90,
						width: 512,
						height: 512,
						size: 2170863,
						sha256:
							"19a03852e01b9456df5ffcb9f7aa4c52ed27e0862a6bfe4ee568c5400151c0f7",
						digits: 5,
					},
				],
			},
		],
	},
	{
		family: "seek",
		kind: "envelope-rise",
		effectId: "7535019075085339928",
		name: "信封打开",
		resourceId: "7535019075085339928",
		packageHash: "5582696e4aeebd98ea58aed3675a1d3a",
		category: "7731",
		vip: true,
		slider: "effects_adjust_speed",
		defaultValue: 0.33333333333333,
		secondarySlider: "effects_adjust_soft",
		secondaryDefault: 0.5,
		extraControls: [
			{
				key: "effects_adjust_noise",
				defaultValue: 0.5,
			},
		],
		fragment: {
			file: "AmazingFeature/effects/LumiGrain/xshader/shaderLib/shaderGLES/0d3fc0dcc16db2811be4a42932edc626.frag",
			size: 9648,
			sha256:
				"f826b5b534034a8349d93ab9619970518958631687b7d63d4808cb69f7a3d4a9",
		},
		stages: [
			{
				file: "AmazingFeature/effects/LumiSoftGlow/xshader/shaderLib/shaderGLES/b7dd94c79e88030e9e7a71fc42b92d17.frag",
				size: 3017,
				sha256:
					"25dd62452063b1724f8c066f24de03feebef82f7c5ef1d49e3c129fa48e799eb",
			},
			{
				file: "AmazingFeature/effects/LumiSoftGlow/xshader/shaderLib/shaderGLES/0c8060323b87d6925c803844c07aa00c.frag",
				size: 1346,
				sha256:
					"56030a38f6dfe5cb1af158aaf2c407a8563da7fad3c16ed7ec5bd9ece2426c00",
			},
			{
				file: "AmazingFeature/effects/LumiSoftGlow/xshader/shaderLib/shaderGLES/90bd4522df84fe599ccf0f28bf33c613.frag",
				size: 1499,
				sha256:
					"a728d86ad82788903bfcd915bb2f1475f8468e8b3bef5f18541f7e00a3b3af4f",
			},
			{
				file: "AmazingFeature/effects/LumiSoftGlow/xshader/shaderLib/shaderGLES/2330c4862f21d11128f50efd5c826885.frag",
				size: 881,
				sha256:
					"5f41893d1138b247aa1d56da712debdb3700a4fe1a325df5fba385b241b63336",
			},
		],
		textures: [
			{
				name: "01.png",
				file: "AmazingFeature/resource/images/01.png",
				size: 54406,
				sha256:
					"dd71d64bdd88b416b05ac098d071b94ec882f8230c0392a44abb3bbde02fc92e",
				width: 512,
				height: 512,
			},
			{
				name: "2.1.png",
				file: "AmazingFeature/resource/images/2.1.png",
				size: 40410,
				sha256:
					"6afff8ab691a6cc9e19249d105378faa996fb930710240088f322c5b642038bd",
				width: 512,
				height: 512,
			},
			{
				name: "2.35.png",
				file: "AmazingFeature/resource/images/2.35.png",
				size: 38202,
				sha256:
					"604bbeca2c3b35001ec623969b060ddd1e0d779fed4094b89379f19d1be4f066",
				width: 512,
				height: 512,
			},
			{
				name: "3.4.png",
				file: "AmazingFeature/resource/images/3.4.png",
				size: 49732,
				sha256:
					"ca8dc07c5d4d67b611e8aaa4a50ea1e3afda6ffe1e4f2cda13045843d2aa05cc",
				width: 512,
				height: 512,
			},
			{
				name: "5.8.png",
				file: "AmazingFeature/resource/images/5.8.png",
				size: 42726,
				sha256:
					"a1c02a9c4934ac5a5b597ad00f9977849f4debdaad54d90aec856a122106d660",
				width: 512,
				height: 512,
			},
			{
				name: "9-16.png",
				file: "AmazingFeature/resource/images/9-16.png",
				size: 45605,
				sha256:
					"5d824a0c823b0657b14d9e283c37269588f852f6ebf14f9331f41fa9cd49dac3",
				width: 512,
				height: 512,
			},
		],
		animation: {
			file: "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			size: 21048,
			sha256:
				"c0f676308ae45bde1a5431176f8a3dfacec33c0b0f8e964d0bc83b9e2ab48eaf",
		},
		clips: [
			{
				file: "AmazingFeature/resource/video/1.1.mp4",
				size: 208201,
				sha256:
					"9ff1d467ff0bfa3f159c9aeb48158f636a04a407c62935a4dc36c1765209b1af",
				width: 1024,
				height: 512,
				frames: 72,
				fps: 24.0,
				packed: true,
			},
			{
				file: "AmazingFeature/resource/video/3.4.mp4",
				size: 270029,
				sha256:
					"c013e56fea2e713845105f64ba5adefb151fdfb902bedcc26240a0ed4da4db21",
				width: 1024,
				height: 512,
				frames: 72,
				fps: 24.0,
				packed: true,
			},
			{
				file: "AmazingFeature/resource/video/5.8.mp4",
				size: 285625,
				sha256:
					"8246e88e4e1dd484808bed53c63dcefb6234156c7d146fbf055e60cc69f0c15e",
				width: 1024,
				height: 512,
				frames: 72,
				fps: 24.0,
				packed: true,
			},
			{
				file: "AmazingFeature/resource/video/9.16.mp4",
				size: 289089,
				sha256:
					"3e5cf1db2f4b6d59a9bec7131e8800557dc15b1cc3887b13830f8b3b3bd033a8",
				width: 1024,
				height: 512,
				frames: 72,
				fps: 24.0,
				packed: true,
			},
			{
				file: "AmazingFeature/resource/video/huoqi.mp4",
				size: 182962,
				sha256:
					"e86971a5cd55e2c76ebe6dad2d9001065950475c913863a73f673fbd40e4971f",
				width: 1024,
				height: 512,
				frames: 72,
				fps: 24.0,
				packed: true,
			},
			{
				file: "AmazingFeature/resource/video/huoqi01.mp4",
				size: 113808,
				sha256:
					"03c8239a4a50e38ccd33a841e738d4663be89f28366ccbd35d5b5cc0e1cb7db1",
				width: 1024,
				height: 512,
				frames: 72,
				fps: 24.0,
				packed: true,
			},
			{
				file: "AmazingFeature/resource/video/huoqi3.4.mp4",
				size: 111009,
				sha256:
					"78010c3912da7d0c1f9f9871c82abf4a521e56805d60d17c325cee98407c95ac",
				width: 1024,
				height: 512,
				frames: 72,
				fps: 24.0,
				packed: true,
			},
			{
				file: "AmazingFeature/resource/video/huoqi5.8.mp4",
				size: 105940,
				sha256:
					"ecf6a21417c5628d0c5e7710a8c8f04874de7f379757de62d2e8b668e6fd86a2",
				width: 1024,
				height: 512,
				frames: 72,
				fps: 24.0,
				packed: true,
			},
		],
	},
] as const;
