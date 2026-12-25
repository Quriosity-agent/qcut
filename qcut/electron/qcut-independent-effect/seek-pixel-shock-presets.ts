export const SEEK_PIXEL_SHOCK_PRESETS = [
	{
		"family": "seek",
		"kind": "pixel-shock",
		"effectId": "7399495097412291840",
		"name": "像素震闪",
		"resourceId": "7349147660290363944",
		"packageHash": "3772ea8ee1c3ac9e0da84cb979e69923",
		"category": "38510",
		"vip": true,
		"slider": "effects_adjust_range",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.3333333333,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/60323337e470d78bf9ebff072be80671/shaderGLES/e179456ca25fe375616726a50c1507a6.frag",
			"size": 268,
			"sha256":
				"ec0e23249a27c95ca8bbe41952eaf4273ab06f712de381e8267e106423b8402b",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/8521751f8a157ea90c27d8315e669e9c/shaderGLES/4eb98b49aead7e3c1368881f6f39fb44.frag",
				"size": 1675,
				"sha256":
					"96755708b65496a19157d94324b9660a98d3f4de10d61172a15a95cfcfbbb003",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/6107d110177ea0810491e25576b3a428/shaderGLES/76dde002130817095b7961927dd4496b.frag",
				"size": 1713,
				"sha256":
					"630831e8602a1b31a07b12e47679a0e413b64d17437198613e7ff8a7c19b7f40",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/61a1aea64b18df0dfbe0c561f00f08bd/shaderGLES/70ece3569ea4387751e9f56b98bcf45d.frag",
				"size": 9439,
				"sha256":
					"bf714df30168f99db99c1bc4a1226207adf1b16b28717d768a8fd8f25db7f5d4",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/b087fc6933c5b9df6cf241910a9152f4/shaderGLES/566fe7b7cae22047834583babd49ec2c.frag",
				"size": 848,
				"sha256":
					"57a90a0255f15de531c9e8ee1677a2255cdb894a37fd5889e81605c62b6f2b2e",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/4bef07b04cbc864a247bad53aad974ef/shaderGLES/ec6a74b7228d5899f1de3353487da161.frag",
				"size": 4135,
				"sha256":
					"7af81c6ad018a037f1f6a6ce930bb12f7a0af1092bedc84f07e7a234ca3e0786",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/b4ea29aa10d817c9d5787a58c793507f/shaderGLES/69e3ca2e26ed2ab426237cf82dc7090d.frag",
				"size": 1613,
				"sha256":
					"004ddb4c927bde27ad654eb45ef71d8bd8dead1948a61bfb5af609876e0817aa",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/6c118abb2047c76dbbb17b93b722341d/shaderGLES/4042216799562d1b2aae26db7a4be9f0.frag",
				"size": 1330,
				"sha256":
					"e22ec4bae0abf110af5659fe7e754d6aaedcfe9fe06df93da373d087567d3500",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/a87e8f3710123a4c80c4f0d0d71700f9/shaderGLES/b551b540fd51a6f0e3262a0e17237f08.frag",
				"size": 2322,
				"sha256":
					"e510ec8cce24f006d9c1f091053be1cb2f5ed8e69a8d6ad06a24a97e1b2d3057",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/35273ce0e9434c53da825bfe6bb55bb3/shaderGLES/297dc46b03434cd33074d60f178b0eee.frag",
				"size": 2943,
				"sha256":
					"bb6ff12dcb3d11ead5e907e539977f2ea8e54239cc9ba8a53b7bf9985c771482",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/6de702b8bde5a24170fbd716f90386e8/shaderGLES/201cb43d606efcf7dd6beb69feb49d4e.frag",
				"size": 303,
				"sha256":
					"f9f80380e6642d324847011cc3d3ac6a84550aa718cd7616159741605697d295",
			},
		],
		"textures": [
			{
				"name": "lut.png",
				"file": "AmazingFeature/image/lut.png",
				"size": 26995,
				"sha256":
					"59ae75140d71300a37d1d0fa5d28307284460d6c02eb4ad89a86d432e26196b6",
				"width": 512,
				"height": 512,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/SeekModeScript.lua",
			"size": 56003,
			"sha256":
				"0620330a97cb23bf9f00e8eed285ee72c43a04a72b65a40030be5b326f0f94ff",
		},
	},
] as const;
