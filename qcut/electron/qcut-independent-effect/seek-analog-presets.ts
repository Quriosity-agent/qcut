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
] as const;
