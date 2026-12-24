export const SEEK_BLUE_FLASH_PRESETS = [
	{
		"family": "seek",
		"kind": "blue-flash-glow",
		"effectId": "7399495497716600098",
		"name": "蓝光爆闪",
		"resourceId": "7288655540341707324",
		"packageHash": "5accd66bbf05da798a3ceda238b4744f",
		"category": "7730",
		"vip": true,
		"slider": "effects_adjust_luminance",
		"defaultValue": 0.8,
		"secondarySlider": "effects_adjust_speed",
		"secondaryDefault": 0.65,
		"extraControls": [
			{
				"key": "effects_adjust_range",
				"defaultValue": 0,
			},
			{
				"key": "effects_adjust_color",
				"defaultValue": 0.8,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/ffecfec2a34e366e17b78da9beef0466/shaderGLES/3e2b8a18bd73124318090047f43e6bef.frag",
			"size": 1783,
			"sha256":
				"103f24f780f90aa0dece68a95c9e1b831e82ba22c5be674ec0e3fd6f0d1bf01e",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/0b335085140085c0955ad6e2d993dbac/shaderGLES/9d89c96662ac2cbd037a0786c70b4fb5.frag",
				"size": 2470,
				"sha256":
					"57c0d6a09d8bd5b6d542b8553770ffad722a5b7fe23a1dea384fa31e457b72fb",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/3b8ab6f2b941248f254699197af12783/shaderGLES/11ad1fe7585a55a503ea2b238b0b8112.frag",
				"size": 2449,
				"sha256":
					"ca83241b80626d83f5f039e03a09e0dafd7e41dd7cbc1445c9258ea53fec55f8",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/8561f8be5d1fdb86a40ad56b34a82381/shaderGLES/ca319ce17bf70648a1befebf0e5835f6.frag",
				"size": 2470,
				"sha256":
					"d3147382b69fcdcbe02b165b2e42988a37bc2793df82cfd26e1c015b1fb64cc8",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/168718fbc2c0ee5b42ca3ff9e1117434/shaderGLES/95624f7dc467ffa7ce6349904d898c9d.frag",
				"size": 2449,
				"sha256":
					"897e98b5d4709400a8fcdbc9178947d961fb57b3de69913d6b9f55fc33134fa3",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/0755d514ba04cae0fb0da43c5d4239e2/shaderGLES/845df1722a08126ba89cf57758567275.frag",
				"size": 3598,
				"sha256":
					"a01e9f74b151c38ab4aba2faf5e17d809b3714507f9864446d970aea5d0f12b6",
			},
		],
		"textures": [
			{
				"name": "background.png",
				"file": "AmazingFeature/images/background.png",
				"size": 427625,
				"sha256":
					"39be6ba61a9de45689ee5209cdfa6df76d9bb1542df0067c5497f8b8bae7eaf1",
				"width": 640,
				"height": 371,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/SeekModeScript.lua",
			"size": 33883,
			"sha256":
				"4aa293b9517639047b5c24730eed3290ed770e46307c05f5c21435e83447ddda",
		},
	},
] as const;
export type BlueFlashKind = (typeof SEEK_BLUE_FLASH_PRESETS)[number]["kind"];

export const SEEK_GLITTER_PRESETS = [
	{
		"family": "seek",
		"kind": "glitter-stars",
		"effectId": "7399494351727922484",
		"name": "闪闪发光 I",
		"resourceId": "7013264540045414926",
		"packageHash": "b62add22d9f69cd7c0a989507861de05",
		"category": "40390",
		"vip": false,
		"slider": "effects_adjust_filter",
		"defaultValue": 1,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 1,
		"extraControls": [
			{
				"key": "effects_adjust_rotate",
				"defaultValue": 1,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/ee64271d110a8653f0b35e4a67253fe1/shaderGLES/97aa7f8a002cc073992087fa61ede67b.frag",
			"size": 165,
			"sha256":
				"3f82c0d3ea8ff2c353d560d6ee541e3a33077acf16331bde76d2e9d9f47d35da",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/b87b04393e237afa6c5543a1888c4d38/shaderGLES/7e792f4e3fc7d6fb8f53cf547f360422.frag",
				"size": 556,
				"sha256":
					"c058220bee5a05e9656cef4914785bcc7e3d734d336a14840e2723dae52e8cae",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/30e05952991ac63f5f982d3add532d59/shaderGLES/a2c1b1a61f4501055f76f14f095ce0d5.frag",
				"size": 3661,
				"sha256":
					"e75f150921cf065b838f978a604fdfd33e9399c630c0e2e6cfc1d9e98cd6c5af",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/58afbeb7edc168aa18ef92eff094f625/shaderGLES/9ec4fca4d34cedf8cfd5d5aee0df342f.frag",
				"size": 1622,
				"sha256":
					"a2a5a4b5edc4f9800258388d17676b330aa3d2ebceda47ae79bfdbe87a031559",
			},
		],
		"textures": [
			{
				"name": "filter.png",
				"file": "AmazingFeature/image/filter.png",
				"size": 273448,
				"sha256":
					"aad29dac6fd5313a67b985047575ce04b8343c75a5a03d6050a0d9ca3da209e5",
				"width": 512,
				"height": 512,
			},
			{
				"name": "kira.png",
				"file": "AmazingFeature/image/kira.png",
				"size": 28916,
				"sha256":
					"fe369d9a1e725866ab39b4869588cb7f4faace8cef50671b0a3b8d7ba27b825a",
				"width": 580,
				"height": 580,
			},
		],
	},
] as const;
export type GlitterKind = (typeof SEEK_GLITTER_PRESETS)[number]["kind"];
