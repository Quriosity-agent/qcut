export const LAYER_SCAN_PRESETS = [
	{
		"family": "seek",
		"kind": "light-scan",
		"effectId": "7399492123436780852",
		"name": "炫光扫描",
		"resourceId": "7367314177741820435",
		"packageHash": "ff7650139b3c82b97b289255d3833ab2",
		"category": "7728",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.35,
		"secondarySlider": "effects_adjust_luminance",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_distortion",
				"defaultValue": 0.66,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/ac5f27851e92c4189440a5313ef4102c/shaderGLES/179b9748dd0f266aeb6f02870f115543.frag",
			"size": 3248,
			"sha256":
				"f3b377f01acdb8b0e65ce07108e3f4a6b1335497339425079fe888213c7a9695",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/57725b82d38a3e4c07cfc0d3af3890da/shaderGLES/bb9d9866ce6fdf7a7ebcc07756c9534d.frag",
				"size": 601,
				"sha256":
					"3c46918cd47971b6d476370edef9becce78e7b26714a5d0c3894ebb8599a5845",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/e28bc793d5a4976a0cb0a935e1a30e7d/shaderGLES/5010ed0919ff063edd7213ab00879aac.frag",
				"size": 5614,
				"sha256":
					"262022554a325ed337794b696691cd75d8e5a9b1a4bfbc3950812aa50b7f27f6",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/2e5ff1ed80ed027f7cf3adf14b5a8311/shaderGLES/feb9095868b363e7cc70e34ce3c6b80c.frag",
				"size": 2850,
				"sha256":
					"9b5e6acf1eb588ae1858664156d0043f5a5f12312725067a6b5b965dbb0a1e49",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/db3d408ae5481c8f48344bc8354a22a3/shaderGLES/668f87b03ef7c43eafadabe14913b7a9.frag",
				"size": 2121,
				"sha256":
					"a5f490a49b26ae19d86d70770998e60ad79f734251abe1141a17d467b0f52c19",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/da3d1a190ae84d23bc3756c99c836856/shaderGLES/011768a6a60ef8dda33f15f14b7f5651.frag",
				"size": 2121,
				"sha256":
					"778b21c7251ef39fef87a1af8d8683bfe73ba3de4ad6b8b38c185cf57ca129ee",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/e927c5eebdeba99b2b05732152117061/shaderGLES/b3a89b62dcbced1a145ae947d304b49b.frag",
				"size": 30735,
				"sha256":
					"2a4a31c25c0e9da355a0d8a9e0c7244498cee893a0a937353490119ac7f11595",
			},
		],
		"textures": [
			{
				"name": "newRotImg.png",
				"file": "AmazingFeature/image/newRotImg.png",
				"size": 1152,
				"sha256":
					"a73e3ebe29940ddbf1e945097c4b0cc1485035df7d2fcce61423c590def474df",
				"width": 512,
				"height": 1,
			},
			{
				"name": "posImg.png",
				"file": "AmazingFeature/image/posImg.png",
				"size": 1059,
				"sha256":
					"1cabf97088df7b1d0dc64024660ec2239691d5ae43d3b07c093598f06560bc52",
				"width": 512,
				"height": 1,
			},
			{
				"name": "mask.png",
				"file": "AmazingFeature/resource/images/mask.png",
				"size": 9445,
				"sha256":
					"cfc9cc8cc8c2d7bae39fe8c075dbb726d1baf9d6a7f149203caa1a7e0b5918cd",
				"width": 500,
				"height": 777,
			},
			{
				"name": "NewAngle2.png",
				"file": "AmazingFeature/image/NewAngle2.png",
				"size": 863,
				"sha256":
					"cb6f2dde28d5cb7e655f3fdb51660c7bfbaae40d9234038e8a0c8bf35fd4ffe0",
				"width": 512,
				"height": 1,
			},
			{
				"name": "NewScale.png",
				"file": "AmazingFeature/image/NewScale.png",
				"size": 909,
				"sha256":
					"acd3a1c55b531db8f1ce77f5a51de6ed32f2d41f15d4d2d9d65ee3c80d5af11f",
				"width": 512,
				"height": 1,
			},
			{
				"name": "GlowI.png",
				"file": "AmazingFeature/image/GlowI.png",
				"size": 783,
				"sha256":
					"c8fe294b2f7120e606ebf7d71b21f7f2de6df1a27e781b79fe00df051b8a776a",
				"width": 512,
				"height": 1,
			},
			{
				"name": "GlowT.png",
				"file": "AmazingFeature/image/GlowT.png",
				"size": 251,
				"sha256":
					"95d7bf9ea8a11f39e4d6bf0af7a97073a49ffcaaf860bb889dab0b2da1121aa4",
				"width": 512,
				"height": 1,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 10349,
			"sha256":
				"05dfffc3cb656bfd43f8f8a336afdaf255f0ece5d0e07b83e4787e0d3f6974c2",
		},
	},
] as const;
