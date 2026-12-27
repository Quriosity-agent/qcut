export const SEEK_ANALOG_PRESETS = [
	{
		"family": "seek",
		"kind": "fixed-color-noise",
		"effectId": "7399497286369250612",
		"name": "彩噪画质",
		"resourceId": "7135711291473138184",
		"packageHash": "9ad61644392439ab43db04e1961031ad",
		"category": "7728",
		"vip": false,
		"slider": "effects_adjust_intensity",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_speed",
		"secondaryDefault": 0.15,
		"extraControls": [
			{
				"key": "effects_adjust_size",
				"defaultValue": 0.6,
			},
			{
				"key": "effects_adjust_filter",
				"defaultValue": 1,
			},
			{
				"key": "effects_adjust_blur",
				"defaultValue": 0.15,
			},
			{
				"key": "effects_adjust_sharpen",
				"defaultValue": 0.35,
			},
			{
				"key": "effects_adjust_noise",
				"defaultValue": 0.5,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/c1622ee5bc86cfeda673abd4bc475eb9/shaderGLES/43ce0c3fe0a83ef6cc3e2fd4493816ad.frag",
			"size": 318,
			"sha256":
				"9b2786c85f2ae3c6953f873d0e079ca4c960a55dadef2fa4670c951d4f09b719",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/13094e9cf4a7f139ac4f66411a2680eb/shaderGLES/0d1610ad0bbcbbcd3b082c9daabeb4e3.frag",
				"size": 474,
				"sha256":
					"f2792517233153221fb1f6630f723ae6ad705cffd7faa56f64a203fb3fac96f4",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/8acd1f5e06e0e7505e4bea9405d0c9eb/shaderGLES/1c176a8f9a9a1cf09f84c22a82283281.frag",
				"size": 897,
				"sha256":
					"d8e9025148f0c024f84409c1afe137b800336924266b4b833981388b2c77f646",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/eb879281bfd9a039b1f759281bfde14c/shaderGLES/34e17d539651ad73b6f7047083bd36a2.frag",
				"size": 2155,
				"sha256":
					"b677801c052c1220e137d70cdf0d18f14a35923dc542e78f963c7b9a3e2ba3bd",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/615ecd497a92a3054cf32a8dba5bc919/shaderGLES/23317aaf5a15e45c6c1647b02d8b9cf3.frag",
				"size": 917,
				"sha256":
					"abbc1d499111488d408f737ef2bd0b31d825a1de747300478c47f367b0600937",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/80b7369d1d61188f1ef24d8ab5d545c3/shaderGLES/e4a79ccba80952f77fc59309283af235.frag",
				"size": 11868,
				"sha256":
					"a765dbaf71fec1a51b600873e42719cb918acf026936067b5ea09745dc4232b9",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/cc2c8c5de98dddaeee7ad10daa10d853/shaderGLES/77f4fca80de6d74be56836a90ea1f65f.frag",
				"size": 6927,
				"sha256":
					"5fe0466cfd2e3e3e80afbfdb21928f600ce5849cf1ceef3cf1ee72777b7e1751",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/4f5ffff4ee8913a3a9c1ca624e78778c/shaderGLES/f4b68d394f4817b8965bfb06d7e79b93.frag",
				"size": 571,
				"sha256":
					"3b01a702c46d40294c3cd1e722d775540b325ac4d2dfe4d90fa49739cf6e5471",
			},
			{
				"file": "AmazingFeature/mesh/mask_faceuv22994_mesh.mesh",
				"size": 45481,
				"sha256":
					"d82f958bcb4140319f733669dde2d7d94d822b8c3f9de2815a803a5eb514a19d",
			},
		],
		"textures": [
			{
				"file": "AmazingFeature/image/BlackFace.png",
				"size": 8810,
				"sha256":
					"3b9984634b7ae55fce01471a726c4f349d19f87d880215079919075c33a905af",
				"width": 200,
				"height": 200,
				"name": "sucaiImageTexture",
			},
			{
				"file": "AmazingFeature/image/filter.png",
				"size": 271142,
				"sha256":
					"148f0255b661223b64cfb3a7f29bc6d92a531b33a31cd0d72125165dd20ecd4d",
				"width": 512,
				"height": 512,
				"name": "myfilter",
			},
		],
	},
	{
		"family": "seek",
		"kind": "negative-trail",
		"effectId": "7399493519930412340",
		"name": "负片拖影",
		"resourceId": "7106748217684922888",
		"packageHash": "3ec3cd74c41f47a6e96720b8a96e17e3",
		"category": "5913750",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_filter",
		"secondaryDefault": 0.95,
		"extraControls": [
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 0.39,
			},
			{
				"key": "effects_adjust_range",
				"defaultValue": 0.95,
			},
		],
		"fragment": {
			"file": "AmazingFeature/prefabs/glitch_AmazingFeature/xshader/pass0.frag",
			"size": 533,
			"sha256":
				"710d815fb55ef702dd226b769b1e2a71ecc1d3c7657f252f40d1666935f9c8a0",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/prefabs/glitch_AmazingFeature/xshader/pass1.frag",
				"size": 1475,
				"sha256":
					"7e888c155571b62988b1b2044e160225c7468cb840c1d5cc2f8938afa69b93f7",
			},
			{
				"file":
					"AmazingFeature/prefabs/glitch_AmazingFeature/xshader/pass2.frag",
				"size": 970,
				"sha256":
					"9265fe877848d53b7ab3dcdcab0bf6910959f3aa2e20d951dfd7f410d8f11205",
			},
			{
				"file":
					"AmazingFeature/prefabs/glitch_AmazingFeature/xshader/pass3.frag",
				"size": 461,
				"sha256":
					"23e6581aacc636854b42becdde50d338e6f80467415e90eb22159206d43c22f7",
			},
			{
				"file":
					"AmazingFeature/prefabs/glitch_AmazingFeature/xshader/pass4.frag",
				"size": 568,
				"sha256":
					"e378f6d65105651f190a09e7122f65a558741942bf0a023d4be2bc47a9ef8261",
			},
			{
				"file":
					"AmazingFeature/prefabs/tuoying_AmazingFeature/xshader/pass5.frag",
				"size": 2282,
				"sha256":
					"9bff85f026f88da2591a2fca4da0c9a50c3ddfd32ca51ee7392d04bd77618c08",
			},
			{
				"file":
					"AmazingFeature/prefabs/tuoying_AmazingFeature/xshader/pass7.frag",
				"size": 4541,
				"sha256":
					"d55869a0ea94605b2cf6112854c4aacb9dce066be3fd80c4e91ac8838083f01f",
			},
		],
		"textures": [
			{
				"file": "AmazingFeature/image/color2.png",
				"size": 1373,
				"sha256":
					"7f6234845317515768281ef426fac24af8849f384fc16ce16a466e1e71d2a9e9",
				"width": 1024,
				"height": 1,
				"name": "_MainTex",
			},
		],
	},
	{
		"family": "seek",
		"kind": "dv-fields",
		"effectId": "7399493469917433103",
		"name": "隔行DV",
		"resourceId": "7215598241558041125",
		"packageHash": "3429986a54fc1d15cc29f7340103540d",
		"category": "5913750",
		"vip": true,
		"slider": "effects_adjust_blur",
		"defaultValue": 0.4,
		"secondarySlider": "effects_adjust_filter",
		"secondaryDefault": 0.8,
		"extraControls": [
			{
				"key": "effects_adjust_sharpen",
				"defaultValue": 0.2,
			},
			{
				"key": "effects_adjust_horizontal_chromatic",
				"defaultValue": 0.2,
			},
		],
		"fragment": {
			"file": "lowPix/xshader/pass0.frag",
			"size": 2130,
			"sha256":
				"6170429520c0c44d30cc84812e5f185c45ed05abcb3a4a4ac11a9b8b4b63ac4d",
		},
		"stages": [
			{
				"file": "lowPix/xshader/pass1.frag",
				"size": 1788,
				"sha256":
					"22791114a88096e04300ce9ff12802d4a1a6fe666489fa6783b290224577920b",
			},
			{
				"file": "lowPix/xshader/pass3.frag",
				"size": 1726,
				"sha256":
					"073ac9c246094cfd36f9f8c458ca409a18f04c52f9180d9360e8631720dd24e9",
			},
			{
				"file": "lowPix/xshader/pass4.frag",
				"size": 2216,
				"sha256":
					"762dc0703da1206dff1aa79317bcb5c0815cd7c4ca4fb60eb5c5bc0b06b6e498",
			},
			{
				"file": "mini90/xshader/blur1.frag",
				"size": 2130,
				"sha256":
					"aa472ab78f986bdd172eb14c8555a2292004d36591c7275a7fbc0b07625f5285",
			},
			{
				"file": "mini90/xshader/blur2.frag",
				"size": 1788,
				"sha256":
					"fc7b59834a27d6b84e4601b642bc784f6def85a7e192bb8bd7672b9a3cf1a7ab",
			},
			{
				"file": "mini90/xshader/pass2.frag",
				"size": 1709,
				"sha256":
					"67e981e82a76cf173c0907e7c21e1cf013aed2b33024b5c2ea4359d054e2d950",
			},
			{
				"file": "mini90/xshader/pass6.frag",
				"size": 1952,
				"sha256":
					"26c768877cb80a84f48ec70d64dbca578715b5240792cc7a904ec3d911532218",
			},
			{
				"file": "glitch/xshader/pass12.frag",
				"size": 872,
				"sha256":
					"215948f121b58337a37fcf5cf2d807736de9d5b2cacfc6578e8e234d40d39898",
			},
			{
				"file": "AmazingFeature/xshader/pass2.frag",
				"size": 906,
				"sha256":
					"dcc7d0099398c18b89f75a274652f354034796847f073e9e14b7f5b0d19abec2",
			},
		],
		"textures": [
			{
				"file": "mini90/image/upsidedown.png",
				"size": 66294,
				"sha256":
					"e16103c3a06e228e5c28de118bf21a03123396e9a52216a9b6338af6721e034c",
				"width": 500,
				"height": 500,
				"name": "MaskImageTexture",
			},
			{
				"file": "mini90/image/momofilter2.png",
				"size": 237820,
				"sha256":
					"3a70f2642c183dc5da04560cedca35bd8b3d7f840487fdf87e87d714f87f093e",
				"width": 512,
				"height": 512,
				"name": "wash",
			},
			{
				"file": "mini90/image/momofilter.png",
				"size": 165299,
				"sha256":
					"2383ec5930a72e3cfaed506b7aaf7a23c7ac3a490b191d49d7ffb03532040892",
				"width": 512,
				"height": 512,
				"name": "grade",
			},
		],
	},
] as const;
