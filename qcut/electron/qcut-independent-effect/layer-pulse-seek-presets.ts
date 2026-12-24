export const LAYER_PULSE_SEEK_PRESETS = [
	{
		"family": "seek",
		"kind": "lens-repeat",
		"effectId": "7399496774555159808",
		"name": "重复变焦",
		"resourceId": "7161285099667853831",
		"packageHash": "2bab5065ea2d509d527e8c847c91b42e",
		"category": "7730",
		"vip": true,
		"slider": "effects_adjust_size",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_luminance",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_texture",
				"defaultValue": 0.65,
			},
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.3333333333333,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/79cbf48f5ad752f39411bdb057a7368a/shaderGLES/496124fcd398141370340d46f2bdcc48.frag",
			"size": 6929,
			"sha256":
				"e3414c167eafe322abd73e248e81ad9351295f04b54383829e1d357c067e8a55",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/19912e34123ef31af6febcc9846d5a84/shaderGLES/dc61827e6f035204628ea87ef3008574.frag",
				"size": 1881,
				"sha256":
					"54b0883efd3bb41033266838898074de4fb80ccad59b4fc1f5ec95a09641bb05",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/335da6be145896627687b14c27fc5510/shaderGLES/755d4eaff503a29622b6a1ef0b95d358.frag",
				"size": 1881,
				"sha256":
					"54b0883efd3bb41033266838898074de4fb80ccad59b4fc1f5ec95a09641bb05",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/789e53e68e9983d064ac4b3ca3074714/shaderGLES/91674d91fe60af6cd17a570545fb1f74.frag",
				"size": 2312,
				"sha256":
					"bf9a66cddf1c3a8d1d8e5f434e1ae2faf29eeee4ac5fcda1e796b6a77912a997",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/a5b220a8cf88206aa891c1fc3c5c52ff/shaderGLES/577d1fa501b18b2ec0184b1473c5098e.frag",
				"size": 981,
				"sha256":
					"0415a5e0d19a24a01fbe4cf32d21b8b4e268e3ec743ee627f372efb09203fbac",
			},
		],
		"textures": [
			{
				"name": "filter.png",
				"file": "AmazingFeature/image/filter.png",
				"size": 2719,
				"sha256":
					"0a1794bd3e66ff8b0517b215b35b81780e761b5f76cba932f32d4714b006ce3c",
				"width": 512,
				"height": 512,
			},
		],
		"clips": [
			{
				"file": "AmazingFeature/video/src1.mp4",
				"size": 1783665,
				"sha256":
					"e3aa58aced30704405d1243f80e71243866021b9bd7d8230c37b5706366ca7ef",
				"fps": 30,
				"width": 1080,
				"height": 1920,
				"frames": 180,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/SeekModeScript.lua",
			"size": 29127,
			"sha256":
				"33604981fc68b0d7aa16f16e7a80a7e0b4fe3d4b9cacd650c7d9f4e46df27463",
		},
	},
	{
		"family": "seek",
		"kind": "cutaway-flash",
		"effectId": "7399493512535805224",
		"name": "随机闪切",
		"resourceId": "7267909305519575608",
		"packageHash": "bf8e7a912a567e2df818406d1731dc2e",
		"category": "7730",
		"vip": true,
		"slider": "effects_adjust_background_animation",
		"defaultValue": 1,
		"secondarySlider": "effects_adjust_speed",
		"secondaryDefault": 0.3333333333,
		"extraControls": [
			{
				"key": "effects_adjust_blur",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_horizontal_chromatic",
				"defaultValue": 0.2,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/4500f77242262c90c472deccb5849cd4/shaderGLES/1ac557ab36af37e0ca4e2fad8a0ff931.frag",
			"size": 525,
			"sha256":
				"1324959e48b37d43c94a8d801bbc696a56d7c897d7cb39b699446c28a543efb0",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/5fbe3ee004d46fa058774ca98dbaead5/shaderGLES/f8edf84292cddca908d88c54d6def02b.frag",
				"size": 206,
				"sha256":
					"4335fd3093eee101500d93eb282c445723b6684f7023191d5ffbef5eb64ab4ec",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/859eeed4f33b70a0c03ea13ecb5fd509/shaderGLES/b3b916e278ec837fd3e4eb6793b3494c.frag",
				"size": 1704,
				"sha256":
					"0c07f7c93468825038a5159645d1ea85478ee845aa1460883e15226b1df11931",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/911c0a3567ffb4fa98673d601665a73b/shaderGLES/c0a943543dc112de38e2a4cc672e001a.frag",
				"size": 579,
				"sha256":
					"d0b9e2641b03d4ded39367e1bbcd367b0fdc693af9412cacc24e941cbb582d0e",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/a5c9b3064c0442662b7b396689c78b0b/shaderGLES/e94f3fd516586d9e1134a095a3e27588.frag",
				"size": 472,
				"sha256":
					"2f6c3c778939c5675ca8b58edf71d86a695bfd899630f61663c34a60a92b8a03",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/b5dcd39c89ce54ebe721c0ee8b13d0d5/shaderGLES/a72e75e69976b89fd55fd8c15fef1121.frag",
				"size": 687,
				"sha256":
					"69431149081166143e5adbcc818191b2de271f4e03bcf9f8a52714d411745763",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/d6794bd50dc2b12242cbec345911cf47/shaderGLES/f60f6d29017f220bd46350acba7ccf31.frag",
				"size": 1704,
				"sha256":
					"0c07f7c93468825038a5159645d1ea85478ee845aa1460883e15226b1df11931",
			},
		],
		"textures": [
			{
				"name": "src2.png",
				"file": "AmazingFeature/image/src2.png",
				"size": 51959,
				"sha256":
					"cdc6e68a168910bced58c71889b1e9225163f9508339c8c0d8122254798b294f",
				"width": 1290,
				"height": 726,
			},
			{
				"name": "src3.png",
				"file": "AmazingFeature/image/src3.png",
				"size": 39978,
				"sha256":
					"54e5c8cb0167e4e96e02f9e255e0422b49840d90e14d1578d0b323405709acd6",
				"width": 720,
				"height": 720,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/SeekModeScript.lua",
			"size": 76777,
			"sha256":
				"9c9b37af855635497cc55b2b394c417ac24c11e220b64b09d00deb8c2e3fb05d",
		},
	},
	{
		"family": "seek",
		"kind": "analog-shutdown",
		"effectId": "7399495203779808552",
		"name": "电视关机",
		"resourceId": "6719656840646365707",
		"packageHash": "7419b81f73eaa5ad8addb6f3b6eb93d2",
		"category": "7731",
		"vip": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_horizontal_chromatic",
		"secondaryDefault": 0.6,
		"extraControls": [
			{
				"key": "effects_adjust_vertical_chromatic",
				"defaultValue": 0.6,
			},
		],
		"fragment": {
			"file":
				"amazingfeature/Library/ShaderData/7cf906c5a386bb60a9d305c58e43e0dc/shaderGLES/c0cc077a8b5d7172740bdb1a6569ccd0.frag",
			"size": 2111,
			"sha256":
				"0a1adc468afa71d169a439d3204527b5a6bace03c2f284fa50a02af04504a854",
		},
		"stages": [
			{
				"file":
					"amazingfeature/Library/ShaderData/820ebedeaceb739f4226235ebf572fe6/shaderGLES/83c5194a8971b0b187c9c4d0bf3caf99.frag",
				"size": 661,
				"sha256":
					"5fb52407d4d4e2c6b3c4414c4fcad7857132d12d6d3b3eb5020a021dbcf1fda1",
			},
			{
				"file":
					"amazingfeature/Library/ShaderData/b0fff013ad38ba1fc372a5fb32643994/shaderGLES/c46cd798a91ef6270badff8b1d1a388a.frag",
				"size": 12863,
				"sha256":
					"a7206fe04df5ac9f7404fc9a40f6fd43c54e22fdcb2da9347b021ae025201a5c",
			},
			{
				"file":
					"amazingfeature/Library/ShaderData/59cf90a9e64ba288d42b84a5d1d3f241/shaderGLES/4d43527215fce9b8293a830ca55f2816.frag",
				"size": 12855,
				"sha256":
					"0cb55bf096238beaf8d854a6c1bf16f69d11000c926301823345f07d1cff8fe6",
			},
		],
		"textures": [
			{
				"name": "clipname2_000.png",
				"file": "amazingfeature/image/clipname2_000.png",
				"size": 14929,
				"sha256":
					"24ccb0b7fdb01e41ce0298d165b19026d527c4dcfc9b4ce125bc56a9fa1f8625",
				"width": 500,
				"height": 889,
			},
		],
		"streams": [
			{
				"fps": 30,
				"paletteAlpha": true,
				"strips": [
					{
						"directory": "amazingfeature/image",
						"prefix": "a_",
						"frames": 10,
						"width": 500,
						"height": 889,
						"size": 70505,
						"sha256":
							"22162595417c155ec8999a508e8b34821ad9e85a8a0a1d63380c3318f3490822",
					},
				],
			},
		],
	},
	{
		"family": "seek",
		"kind": "spectrum-phantom",
		"effectId": "7399491955006164239",
		"name": "彩色拖影",
		"resourceId": "7145058273723421214",
		"packageHash": "29d68043b21ce8a983b57ef5e73d6aef",
		"category": "38510",
		"vip": true,
		"slider": "effects_adjust_intensity",
		"defaultValue": 0.8,
		"secondarySlider": "effects_adjust_color",
		"secondaryDefault": 0,
		"extraControls": [
			{
				"key": "effects_adjust_blur",
				"defaultValue": 0.1,
			},
			{
				"key": "effects_adjust_range",
				"defaultValue": 1,
			},
		],
		"fragment": {
			"file": "AmazingFeature/xshader/gray.frag",
			"size": 467,
			"sha256":
				"3669d2e833eb3703c7c84074bc3670041be6c429b6cabbc33ad817015a704b23",
		},
		"stages": [
			{
				"file": "AmazingFeature/xshader/rotate_blur.frag",
				"size": 878,
				"sha256":
					"58ca108f11a6d28dd140e09bb2000bba69033c9f3beccb1e754c750c99e85b9c",
			},
			{
				"file": "AmazingFeature/xshader/radius_blur.frag",
				"size": 653,
				"sha256":
					"16f2bd3ffb65f370cd226648ed734c6feadd50bd0d090b27359a46f0846c1267",
			},
			{
				"file": "AmazingFeature/xshader/phantom_blend.frag",
				"size": 312,
				"sha256":
					"e09abb94a598b522704d14692e313c85aa5f1fa54b6cd583c7ab2ba9cb03ac35",
			},
			{
				"file": "AmazingFeature/xshader/gradient.frag",
				"size": 1329,
				"sha256":
					"811cea129ddd724d9f1781718bcd59e1dd99d2351f69c49e43100d72bc900602",
			},
			{
				"file": "AmazingFeature/xshader/filter.frag",
				"size": 971,
				"sha256":
					"1d75c4607db86bce1fbfa5f7f47da7735cdb880aa602dea72636ddba2e068874",
			},
			{
				"file": "AmazingFeature/xshader/blend.frag",
				"size": 1015,
				"sha256":
					"eafb9fe3cd4180703eedfa003be53b5e83d14d8d2623fd53d8a78218d5d461da",
			},
		],
		"textures": [
			{
				"name": "color1.png",
				"file": "AmazingFeature/image/color1.png",
				"size": 2354,
				"sha256":
					"7aba77ed20b04022db5e547df9e9ec79b57d22a0947085450b8c80ce3dfb9959",
				"width": 1024,
				"height": 1,
			},
			{
				"name": "filter0.png",
				"file": "AmazingFeature/image/filter0.png",
				"size": 2015,
				"sha256":
					"acd9f5d3e82544bcdcb8bad0501358ff0e7800f9a9ffa85132904814f7fab377",
				"width": 512,
				"height": 512,
			},
			{
				"name": "filter1.png",
				"file": "AmazingFeature/image/filter1.png",
				"size": 76406,
				"sha256":
					"e2c74fd1d2863b199b366e5c08f028c59743620bd21d5a14a1e7d4be9a009a3a",
				"width": 512,
				"height": 512,
			},
			{
				"name": "filter2.png",
				"file": "AmazingFeature/image/filter2.png",
				"size": 2559,
				"sha256":
					"30377a09161ec82fc1ef12494128cc635f237e8f458f1f4e37f7d9200d7b0c1e",
				"width": 512,
				"height": 512,
			},
		],
	},
	{
		"family": "seek",
		"kind": "light-flow",
		"effectId": "7399491596191943970",
		"name": "光影流动",
		"resourceId": "7104115841662194206",
		"packageHash": "158082f791a0166f9c7496a2822085d3",
		"category": "39539",
		"vip": true,
		"slider": "effects_adjust_noise",
		"defaultValue": 0.5699000358581543,
		"secondarySlider": "effects_adjust_range",
		"secondaryDefault": 0.5537999868392944,
		"extraControls": [
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 0.9785000085830688,
			},
			{
				"key": "effects_adjust_filter",
				"defaultValue": 0.7850000858306885,
			},
		],
		"fragment": {
			"file": "AmazingFeature/prefabs/yicai_SkinFilter/xshader/skinseg.frag",
			"size": 743,
			"sha256":
				"175e0903a2f5f6b276bc68c62a6c011106cf2759bdfc944197defa98b0358b4d",
		},
		"stages": [
			{
				"file": "AmazingFeature/prefabs/yicai_SkinFilter/xshader/noise.frag",
				"size": 1623,
				"sha256":
					"339fc5a85230de07f6112f2cbc88cc78c228e5d8ad68ae5ce813b7cd7a13f1cd",
			},
			{
				"file":
					"AmazingFeature/prefabs/tuoying_AmazingFeature/xshader/pass0.frag",
				"size": 533,
				"sha256":
					"710d815fb55ef702dd226b769b1e2a71ecc1d3c7657f252f40d1666935f9c8a0",
			},
			{
				"file":
					"AmazingFeature/prefabs/tuoying_AmazingFeature/xshader/pass1.frag",
				"size": 1679,
				"sha256":
					"a2949b4f828ba480766ff98dae238c0a66a5f189423269c171c9c051431f586e",
			},
			{
				"file":
					"AmazingFeature/prefabs/tuoying_AmazingFeature/xshader/pass2.frag",
				"size": 1088,
				"sha256":
					"f41a6f8200e5967bae33b532b1115e4bec90558291d6cddb6220c84bfc07112c",
			},
			{
				"file":
					"AmazingFeature/prefabs/tuoying_AmazingFeature/xshader/pass3.frag",
				"size": 461,
				"sha256":
					"23e6581aacc636854b42becdde50d338e6f80467415e90eb22159206d43c22f7",
			},
			{
				"file":
					"AmazingFeature/prefabs/tuoying_AmazingFeature/xshader/pass4.frag",
				"size": 704,
				"sha256":
					"f251871c34443999f705c9b31f6f4548d0e40ef8b05a4719ad1e62884b0d6d21",
			},
		],
		"textures": [
			{
				"name": "filter.png",
				"file": "AmazingFeature/prefabs/yicai_SkinFilter/image/filter.png",
				"size": 186667,
				"sha256":
					"162ad50ffd9df750a4ed8156377c7851c0bccf01b813dd1a13cf44139d88109b",
				"width": 512,
				"height": 512,
			},
		],
	},
] as const;
