export const SEEK_FLASH_MOTION_PRESETS = [
	{
		"family": "seek",
		"kind": "flash-tremor",
		"effectId": "7399493181068315919",
		"name": "闪光震动",
		"resourceId": "7260437169389441597",
		"packageHash": "4789db61c42fb925fe34643f76a4f74d",
		"category": "7730",
		"vip": false,
		"slider": "effects_adjust_color",
		"defaultValue": 0,
		"secondarySlider": "effects_adjust_range",
		"secondaryDefault": 0.58,
		"extraControls": [
			{
				"key": "effects_adjust_background_animation",
				"defaultValue": 0,
			},
			{
				"key": "effects_adjust_luminance",
				"defaultValue": 0.6,
			},
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.33,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/3c6efb6fb3e045ca60dd830766f5540a/shaderGLES/ccf6d4520e44e0ffc4e77a5e6c4b04fc.frag",
			"size": 2442,
			"sha256":
				"394e12b79cf3ce8398930c0bd819f7e0186c70e35eee2343bc206c40644f0d18",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/0af46f5a33d930c6853b8ae6f41b2e0a/shaderGLES/b495f2be78e9b5ed4514d6204381930e.frag",
				"size": 1330,
				"sha256":
					"8f609ed3fb52ad7f0d8ea837ff452d9774a62d5b3537c7f9c28c074c4bc8cb17",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/e88fa54b605804b5ffe920ecafecf255/shaderGLES/66916cafc71462dbc7eb555b49b928f0.frag",
				"size": 1331,
				"sha256":
					"df47fc7a64eb834cad6138fae2606f33c21573a4ef6bd4d95d0ee58e35ab4137",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/a566cbc9d4a6c40a2c7f4758577ee4fc/shaderGLES/528419ae667f94e4de1793463ebe29ea.frag",
				"size": 1144,
				"sha256":
					"2f2980455e5c4f03fbaf25307d5fa35be10c2f98e13bb3b0caae9a262e1827bd",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/82f112bc36b487138daa100e05bad819/shaderGLES/dae978164b1752217d744193f5732f9a.frag",
				"size": 2470,
				"sha256":
					"57c0d6a09d8bd5b6d542b8553770ffad722a5b7fe23a1dea384fa31e457b72fb",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/a3dcab532f72d66f2c2498254bc2b974/shaderGLES/5b36e06ef8c68f5d0306801fd67a4f13.frag",
				"size": 2449,
				"sha256":
					"ca83241b80626d83f5f039e03a09e0dafd7e41dd7cbc1445c9258ea53fec55f8",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/a728dc8bce13bdde59e502ab97259521/shaderGLES/31476d934c63283f87ea1a83f21c317a.frag",
				"size": 2470,
				"sha256":
					"d3147382b69fcdcbe02b165b2e42988a37bc2793df82cfd26e1c015b1fb64cc8",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/ac001ca923b13145eb8282c56bf50a24/shaderGLES/325dcf17bf4ee2bffb7ffe9b525b6d44.frag",
				"size": 2449,
				"sha256":
					"897e98b5d4709400a8fcdbc9178947d961fb57b3de69913d6b9f55fc33134fa3",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/7a8156c504ad00354b202d5e2424c729/shaderGLES/50c2e5803486ff8c031fb1c5fdbff632.frag",
				"size": 3629,
				"sha256":
					"4f0578b5291183eede1084097a047496b0cf7b7426de0e516986816b804bf930",
			},
			{
				"file":
					"sucai/Library/ShaderData/ba48ee837d987dbb51147ec4bbe99715/shaderGLES/9369685d942aeaed98804e7c50934c2b.frag",
				"size": 13306,
				"sha256":
					"af03b3625eaabb118695dfcc18b5f3a7b300f0dfeadf34afb8cf942aa7d083dc",
			},
		],
		"textures": [
			{
				"name": "purpleFilter.png",
				"file": "AmazingFeature/image/purpleFilter.png",
				"size": 76707,
				"sha256":
					"a8f78752e60243c2d266e332d632e45fb9a5952f5c6344516a6acadcbf2e8f27",
				"width": 512,
				"height": 512,
			},
			{
				"name": "grayFilter.png",
				"file": "AmazingFeature/image/grayFilter.png",
				"size": 69643,
				"sha256":
					"a92a5a13194a3c4cff528d80e2b746431ac9ec8898ffb17196f89695152da177",
				"width": 512,
				"height": 512,
			},
		],
		"animation": {
			"file": "AmazingFeature/effects/Glow/lua/SeekModeScript.lua",
			"size": 25913,
			"sha256":
				"89685e68319d2bf0c20e39d096c27d523245ac827ab3d7eaafd25b9df3cf3cec",
		},
		"streams": [
			{
				"fps": 30,
				"paletteAlpha": true,
				"strips": [
					{
						"directory": "sucai/seq/A",
						"prefix": "A_",
						"frames": 23,
						"width": 800,
						"height": 800,
						"size": 40268,
						"sha256":
							"a4e083f7398f81c38ac2e6cd0d3e116386cd490ba13244006483b6fe207433ad",
						"startIndex": 4,
					},
				],
			},
			{
				"fps": 30,
				"paletteAlpha": true,
				"strips": [
					{
						"directory": "sucai/seq/A",
						"prefix": "A_",
						"frames": 19,
						"width": 800,
						"height": 800,
						"size": 13555,
						"sha256":
							"ef3f6fd13cb1ea8d732e64f739c8da403b6a377c942adb709fdd73bade0288c1",
						"startIndex": 36,
					},
				],
			},
		],
	},
] as const;
