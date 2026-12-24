export const LAYER_BENT_PRESETS = [
	{
		"family": "seek",
		"kind": "bent-glitch",
		"effectId": "7405158568577535232",
		"name": "弯曲故障",
		"resourceId": "7403295225700946441",
		"packageHash": "dd21cfb3ebd14e6620b81e850ffeaf7a",
		"category": "39264",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_distortion",
		"secondaryDefault": 0.33333333333333,
		"extraControls": [
			{
				"key": "effects_adjust_background_animation",
				"defaultValue": 0.2,
			},
			{
				"key": "effects_adjust_texture",
				"defaultValue": 0.2,
			},
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 0.2,
			},
			{
				"key": "effects_adjust_filter",
				"defaultValue": 0.6993006993007,
			},
			{
				"key": "effects_adjust_range",
				"defaultValue": 0.25,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/b68b7e89b9ac135df921b5065e7ce565/shaderGLES/4f6268c061028501c3075770c10d52b5.frag",
			"size": 2635,
			"sha256":
				"29bf83ac9583dc283922ace74937bab328bb9f1894303967a8733f9033569706",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/fd6a7c5e5c751df7edba0c170f6e5915/shaderGLES/d0e1c1b8d7b4c682c417b042a7839ab4.frag",
				"size": 12636,
				"sha256":
					"835cfeb11a6c9a213b06dc7adf2b8be05a4afb7eac78947baf39fbd885988289",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/40d6c59506585f930fe582c04d7fee9d/shaderGLES/013a83bc1193746c0be0030472d2fc74.frag",
				"size": 1902,
				"sha256":
					"f03b8813151e4a3470a8db4100aa48a0ba982b9fd40b1bc5043e7e684dc8b4fd",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/9557d5bdb0ede74f84d9afaaad6ff642/shaderGLES/1ddd2675ac29ad01198b1a7102ef8ae9.frag",
				"size": 4786,
				"sha256":
					"e2a2846f8d7b505d50bc17913c8f77284f038acf4f0b479a2a7e6f1846192d6b",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/90a2c94681ee5816b59d22c1500a725c/shaderGLES/8da241541616b57481259724da23d714.frag",
				"size": 1535,
				"sha256":
					"bfdbdc49e7801619e1c637304076bfdcc222a951f9b0a391089dd2536d794846",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/84c96e34115ae774fe43f288bfbb94b1/shaderGLES/df4f97214b235cc0281d3113ed7dd0d3.frag",
				"size": 1584,
				"sha256":
					"fc454c49d1062b25b97d24ff533183c95542b70c9aa4f9d77ca4bf217b008658",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/0e22ac1427e6b5d91dc345e07cbe6856/shaderGLES/e3f476259868f6bb793ec2fcfbcbbee7.frag",
				"size": 43233,
				"sha256":
					"046d08e29661630421ed8791452b73cec9460225ce784cf1e3ff462b6b39a9a1",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/9557d5bdb0ede74f84d9afaaad6ff642/shaderGLES/1ddd2675ac29ad01198b1a7102ef8ae9.vert",
				"size": 18857,
				"sha256":
					"b50dbfdd693a099a22debae8eaf0262ba39b846cd3cd52a3a38d37b872e71a55",
			},
			{
				"file": "AmazingFeature/effects/LumiWarp/mesh/plane.mesh",
				"size": 473308,
				"sha256":
					"2e33101df6ac0e4ce4b45cf35d5c33fb1807bcc4b70dd14b629efafe31a364b9",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/fd6a7c5e5c751df7edba0c170f6e5915/shaderGLES/d0e1c1b8d7b4c682c417b042a7839ab4.vert",
				"size": 217,
				"sha256":
					"0cfb0415334dbc1afdd970bff52cd4f18cfb7a3c6f1225e689211759285c11bb",
			},
		],
		"textures": [
			{
				"name": "line_DJ.png",
				"file": "AmazingFeature/resource/images/line_DJ.png",
				"size": 9484,
				"sha256":
					"6b33454c3be27a974eaead2f9a32e626da7a04499541e5209f3366df682df8f6",
				"width": 540,
				"height": 960,
			},
			{
				"name": "mask.png",
				"file": "AmazingFeature/effects/LumiDisplacementMap/image/mask.png",
				"size": 2392,
				"sha256":
					"413eaf2ee8b3f59b6cadd531c83a3452285b9a55e9bff7f9982dfa950f727313",
				"width": 256,
				"height": 256,
			},
			{
				"name": "filter_bg.png",
				"file": "AmazingFeature/resource/images/filter_bg.png",
				"size": 251938,
				"sha256":
					"5df17d160d3bce313b41669a653fc37fe3638fc4926228e72fb11ee22d8e2e81",
				"width": 512,
				"height": 512,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 21746,
			"sha256":
				"50cc088d5e7a14870124278f6ded4d837fbfbb64e62d26db646b0ff129218f52",
		},
		"clips": [
			{
				"file": "AmazingFeature/resource/video/ZHT.mp4",
				"size": 220392,
				"sha256":
					"5cbb268bafd2720aaaa5fc08d8582f477c56ccb24d47d669b65004be7bd52f5f",
				"width": 540,
				"height": 960,
				"frames": 90,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/shadow_XC.mp4",
				"size": 22239,
				"sha256":
					"f34f62eb350573cbb7405835d09981a7c54fd2369a8478bfc02ef92647ce08f2",
				"width": 360,
				"height": 640,
				"frames": 90,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/blackDown_XC.mp4",
				"size": 68074,
				"sha256":
					"d6cbb45acd97370496a5b8a113ff85f3377ccfe3664ed51c7357e28a559e2f24",
				"width": 360,
				"height": 640,
				"frames": 90,
				"fps": 30.0,
				"packed": false,
			},
		],
	},
] as const;
