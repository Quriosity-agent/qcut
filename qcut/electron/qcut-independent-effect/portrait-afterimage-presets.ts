export const PORTRAIT_AFTERIMAGES = [
	{
		"family": "portrait-effect",
		"kind": "portrait-shadow",
		"effectId": "7399497983747755299",
		"name": "影分身",
		"resourceId": "7306822259186864691",
		"packageHash": "8b56cad2ceea2a29ca7851a4f4b6b312",
		"category": "40521",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.333333333,
		"secondarySlider": "effects_adjust_luminance",
		"secondaryDefault": 1,
		"extraControls": [
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 1,
			},
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 71457,
			"sha256":
				"e97cc231a0ad286df719a516c75074540b759b16fd64c21e6bd5caccbc06f177",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"725a448fdcf0f5babbd78035a062a83f",
					"shaderGLES",
					"b8a348766ec15a039603f330b867681c.frag",
				],
				"size": 252,
				"sha256":
					"3816e6ec808c524172e71968e6c6511d6308ed0b2deed2d16bc77241b992aa95",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"526ab461b2dbade6db117915a51ecaec",
					"shaderGLES",
					"be2674685cc2e3259563f678e52290e1.frag",
				],
				"size": 304,
				"sha256":
					"a50a6a9197957899a755b0669496524eb7dd5e3bca744dab02ad76db2726e00d",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"5fb192588128123a086aeef7aaae2602",
					"shaderGLES",
					"d5ce437af4c4d727ce06caf0f206a8ba.frag",
				],
				"size": 1127,
				"sha256":
					"fa6563d93f45b6fd90c2c8f7faf059938e3f1958552565b7491c2bd7f09207d6",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"50707051b8de08af71a217e110cb1d4c",
					"shaderGLES",
					"16a149602ff0eae98d6c97a7a9abc148.frag",
				],
				"size": 3400,
				"sha256":
					"ee9b3936fa7487bf98dbdc824b6f0b9f44269e52672c02113b2b76c649cb7999",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"f13b8950f688be2782deab2455df94cc",
					"shaderGLES",
					"f00716253626f78802ada1284b4bd56d.frag",
				],
				"size": 1874,
				"sha256":
					"bf879f526248d5b5a23313f2671851e0271366a6db410c5be9270cfd033f0a40",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"e6f3fdca0088799a0ea19acf95ad5817",
					"shaderGLES",
					"6299637da0f7b12c8fd8f2eb0cd27ae0.frag",
				],
				"size": 1853,
				"sha256":
					"53e2a97537b1f8212a9654cc8535a9af828eb8ab73d6941c4fcc17ed55b07b74",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"181e7fec8875df8dd0ed7f076d1c11f4",
					"shaderGLES",
					"9e3e767a3a241e1a6063ae436081ea96.frag",
				],
				"size": 9028,
				"sha256":
					"df66189ad2888010157b1d6246160296244adc83231e0f2d70b340a8d490b519",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"d9a325b4367a1e72f9954c738298a83e",
					"shaderGLES",
					"900e53a4dcd98ab4ea097a68718c2c68.frag",
				],
				"size": 2098,
				"sha256":
					"009790a2eccff4b37ad3694813cf48330e84024ccb9e508b6ef2c4d6679de976",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"bcbd4165a5796af0065bf53e231139ca",
					"shaderGLES",
					"e6ec81fbed60c8ac0cf296961694618a.frag",
				],
				"size": 995,
				"sha256":
					"7818349fadad9f0b23e5bdb909356c7b1cd6f3d2b92d2865275716d8ed86499a",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"0504644ee2edb72b29c16f4fd63dac3a",
					"shaderGLES",
					"6119912c028188e2569a97658dc8d78e.frag",
				],
				"size": 725,
				"sha256":
					"634776e6d9fc89d1ad428e79164e944d3260dffb32df2a32326e2a9e35029d86",
			},
		],
	},
	{
		"family": "portrait-effect",
		"kind": "portrait-dash",
		"effectId": "7399498608493612328",
		"name": "瞬移",
		"resourceId": "7322735107280736805",
		"packageHash": "da5a89395319578690a3df05b406eb12",
		"category": "40521",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_luminance",
		"defaultValue": 0.6,
		"secondarySlider": "effects_adjust_speed",
		"secondaryDefault": 0.6,
		"extraControls": [
			{
				"key": "effects_adjust_size",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 0.7,
			},
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 26006,
			"sha256":
				"0f0dc759c43df9a9ce09d6118e22c2c2e032ea740d4508af0a6dbe5343ca1faa",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"495f13a2b6f4365ac76bd6d957aaafa1",
					"shaderGLES",
					"b3ab7ae9737d90a2cb596550690741a7.frag",
				],
				"size": 367,
				"sha256":
					"18f5d1e0250efbc4a215dcdc3cf274658d5e94f33700a1ee20332d40dd4e5168",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"aec03593e0fa6ab6a32b6b63496b8a31",
					"shaderGLES",
					"6a61ae7e002bfe4c02c8ee09e646f5f2.frag",
				],
				"size": 2092,
				"sha256":
					"5eab94039ed9ebc1e57bf7f93ec3a2003c598579a4c88bbf72f58825d903f36a",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"b7882ceedb216b14e6f1c919df49bb97",
					"shaderGLES",
					"3b1804fc48797a0a7f5212b60d594fbf.frag",
				],
				"size": 4157,
				"sha256":
					"d4aff122d392507b5e8b44e3c54a80820d8d1d85d3a59cb3aea3fa42a684a7da",
			},
			{
				"segments": ["AmazingFeature", "xshader", "shake.frag"],
				"size": 397,
				"sha256":
					"d6096c424508fbf255e8cd7b3f8283b14232576a88d971ca3fd8f1c3518905a0",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"ac1a2ecaf2132a96848df6a9be4ca4ac",
					"shaderGLES",
					"283aa969be64baadc02f4fdabcce1015.frag",
				],
				"size": 14246,
				"sha256":
					"9235f61b7ff4f57bfbf312b56d19e4a019b5c47b8a72c5bdb62c4b8d768354b9",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"db371fc2149869c62cf63568e48630f3",
					"shaderGLES",
					"3fb81e9fabbc6ebab5eb193b9ecfafb0.frag",
				],
				"size": 1038,
				"sha256":
					"7f042608767190aee9c57f2d34a3064729410991fba0bf80245d50f7a76a465f",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"b5ce09f1b80b826e6a33db7d203af76e",
					"shaderGLES",
					"b120ba7c33de6c41e45a4b5d35d1a7f0.frag",
				],
				"size": 263,
				"sha256":
					"e5a23da2f69b2501717bfdcb7f81b6beaac97bf8e80baf166be6725b15312f79",
			},
		],
	},
	{
		"family": "portrait-effect",
		"kind": "portrait-voltage",
		"effectId": "7399499278898482432",
		"name": "电光灼烧",
		"resourceId": "7259649795571061305",
		"packageHash": "3e5d0b31ae925f24539d89b017879815",
		"category": "34207",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_rotate",
		"defaultValue": 0.73,
		"secondarySlider": "effects_adjust_color",
		"secondaryDefault": 0.8,
		"extraControls": [
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 0.7,
			},
			{
				"key": "effects_adjust_distortion",
				"defaultValue": 0.3,
			},
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.33,
			},
			{
				"key": "effects_adjust_size",
				"defaultValue": 0.5,
			},
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 15159,
			"sha256":
				"625888886260aad666278569b8caa72bb9ebac12acea2098035a52a29c9c126e",
		},
		"shaders": [
			{
				"segments": ["AmazingFeature", "xshader", "noise.frag"],
				"size": 5283,
				"sha256":
					"f3a9ea1baa7ef15bbd8d4e0312ca65f7cfe2d4636381d1f6b16ad023b43ccacb",
			},
			{
				"segments": ["AmazingFeature", "xshader", "threshold.frag"],
				"size": 396,
				"sha256":
					"3be1a18a544d3291279195e66e09c6fca8095bf0c1322cc94f8afc6723046f54",
			},
			{
				"segments": ["AmazingFeature", "xshader", "resize_blur.frag"],
				"size": 467,
				"sha256":
					"9e36748eb37022c1fc6cacb26b2e2639669609964c5bf415e51b7b77b7b2413e",
			},
			{
				"segments": ["AmazingFeature", "xshader", "blur.frag"],
				"size": 706,
				"sha256":
					"cd303859ec6d83a7647eadf19f5fb5a63b5e0928d4434ccef9917b06e288b832",
			},
			{
				"segments": ["AmazingFeature", "xshader", "genScanDist.frag"],
				"size": 1776,
				"sha256":
					"218549d1dca81d9da2bbb3705b76f33c9285e781d9e1c8fbea189f79e8168832",
			},
			{
				"segments": ["AmazingFeature", "xshader", "genScanLineCore.frag"],
				"size": 2252,
				"sha256":
					"5ebf5a65786c5112aed720dde37247b53126efb144b375c40b5692a0c33aed1f",
			},
			{
				"segments": ["AmazingFeature", "xshader", "splitScanLine.frag"],
				"size": 1959,
				"sha256":
					"3d135a8545c9a5fe5e18434260d795765e46ce909ecd4802520196b127b0b365",
			},
			{
				"segments": ["AmazingFeature", "xshader", "calcLineDensity.frag"],
				"size": 1409,
				"sha256":
					"c1a620bcf9151d224921ba6e938f1fcf542cffed8ef68681d56d7fef54b18c96",
			},
			{
				"segments": ["AmazingFeature", "xshader", "blur_static.frag"],
				"size": 6747,
				"sha256":
					"4873ff9537a18ecd995be0ca4c9136565a04ab864add30b08697a78b07cc4180",
			},
			{
				"segments": ["AmazingFeature", "xshader", "blending.frag"],
				"size": 2437,
				"sha256":
					"05ff5d1080500dcb88d7d1b6c3cb0c7221ebc049c61ca9e90ba0d1c7714ede53",
			},
		],
		"images": [
			{
				"segments": ["AmazingFeature", "image", "filter.png"],
				"size": 179464,
				"sha256":
					"5973f86ef4b36d94071c9da41109b8f7a6933f73ccb9c3283953e3884fddaf8f",
				"width": 512,
				"height": 512,
			},
			{
				"segments": ["AmazingFeature", "image", "colorMap.png"],
				"size": 10895,
				"sha256":
					"d10dee13acf13d3339dacdb4b5541665229845a8fd843cf10df624c3c6e15c66",
				"width": 300,
				"height": 50,
			},
		],
	},
] as const;
