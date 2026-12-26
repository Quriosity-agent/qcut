const ring = {
	"fps": 16,
	"strips": [
		{
			"directory": "AmazingFeature/seq/2-fire",
			"prefix": "2-fire_",
			"digits": 5,
			"width": 500,
			"height": 500,
			"frames": 18,
			"size": 634707,
			"sha256":
				"c47ddf566d01c4aabc73a5704fe4d5972cba2ae77b14c18679dc96b251f2817f",
		},
	],
	"paletteAlpha": true,
} as const;
export const BODY_EMITTERS = [
	{
		"family": "portrait-effect",
		"kind": "body-emitter",
		"effectId": "7399498303076846888",
		"name": "火焰图腾",
		"resourceId": "7009186785662079524",
		"packageHash": "35e9cbe081d47066558a717ce3a774d8",
		"category": "34207",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_color",
		"secondaryDefault": 1,
		"streams": [
			{
				"fps": 16,
				"strips": [
					{
						"directory": "AmazingFeature/seq/8-huo 2",
						"prefix": "8-huo 2_",
						"digits": 5,
						"width": 600,
						"height": 600,
						"frames": 42,
						"size": 1859224,
						"sha256":
							"9e545f41aafd2f0379d61f14ebbfa050de0a5509cba11df5110b93dd97481f6d",
					},
				],
				"paletteAlpha": true,
			},
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 8490,
			"sha256":
				"93d499770e78d2963783a0c44200ace303bdf10b1ba69274fe64ab13e1e3615f",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"xshader",
					"gles2_sprite2d_alphamatting.frag",
				],
				"size": 1215,
				"sha256":
					"ae05f3bee8932ec21918b53778dd6b16958853fec8ed7a17d2c85b348c3d80c7",
			},
			{
				"segments": ["AmazingFeature", "xshader", "outputMix.frag"],
				"size": 7458,
				"sha256":
					"dd80bedc709c7bee57a15c8c463182905df8358ab7a4b65abf810b68b31f103e",
			},
		],
		"controls": [
			{
				"segments": [
					"AmazingFeature",
					"pass",
					"skeleton2DStencil",
					"lua",
					"SkeletonControlCenter.lua",
				],
				"size": 11414,
				"sha256":
					"2c97f5b1273dc4e21752e730e5f87c72d97afd7460f93b978a0514f5c78d11af",
			},
		],
		"layout": "flame",
		"needsPose": false,
	},
	{
		"family": "portrait-effect",
		"kind": "body-emitter",
		"effectId": "7399498318591577379",
		"name": "电光放射",
		"resourceId": "7011414375130993188",
		"packageHash": "36f84428b35ee89b6084970d5711c9b7",
		"category": "34207",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_size",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_color",
		"secondaryDefault": 1,
		"extraControls": [
			{
				"key": "effects_adjust_vertical_shift",
				"defaultValue": 0.5,
			},
		],
		"streams": [
			{
				"fps": 16,
				"strips": [
					{
						"directory": "AmazingFeature/seq/1-dian",
						"prefix": "1-dian_",
						"digits": 5,
						"width": 500,
						"height": 500,
						"frames": 24,
						"size": 401834,
						"sha256":
							"bae317f75307bb4715eeaa2fcd53136755efe078da1800a4bacbce8a01e3fc2e",
					},
				],
				"paletteAlpha": true,
			},
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 5166,
			"sha256":
				"5ff69eaa19c0820ee84cd1f7b67ae509595c877e2a8719c695b21184f1359ef4",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"1755d4c9b0b13370ae2331439299c436",
					"shaderGLES",
					"63507f469f968ee6cd2342520dc7c61e.frag",
				],
				"size": 923,
				"sha256":
					"8c38e2c6468404791d3fd4138f852426921786683b5d1e78469a58d86a8c35b7",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"b47af9595572d190874d2989144cad8b",
					"shaderGLES",
					"606c8ba31d61c924e0364da047039885.frag",
				],
				"size": 7418,
				"sha256":
					"8613faff19228514108c2f5f2d985c805e6874f84f33c3bedcbbf224d9a94245",
			},
		],
		"controls": [
			{
				"segments": [
					"AmazingFeature",
					"pass",
					"skeleton2DStencil",
					"lua",
					"SkeletonControlCenter.lua",
				],
				"size": 9424,
				"sha256":
					"6cb55f58975882b6d77618eefcdf44b37ae37eb3fde3c534c192e4fd04629380",
			},
		],
		"layout": "voltage",
		"needsPose": true,
	},
	{
		"family": "portrait-effect",
		"kind": "body-emitter",
		"effectId": "7399498911896964387",
		"name": "九尾狐",
		"resourceId": "7011416501160776228",
		"packageHash": "12afdb69b18ec5127874f04d6f3fdefd",
		"category": "34207",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_size",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_color",
		"secondaryDefault": 1,
		"extraControls": [
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.5,
			},
		],
		"streams": [
			{
				"fps": 16,
				"strips": [
					{
						"directory": "AmazingFeature/seq/jiuwei",
						"prefix": "jiuwei_",
						"digits": 5,
						"width": 627,
						"height": 640,
						"frames": 35,
						"size": 2304747,
						"sha256":
							"f743c8ea9cf255321a9d40d80ac51aa8b20f2b77a78b6bf8430572e99f577bb2",
					},
				],
				"paletteAlpha": true,
			},
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 4416,
			"sha256":
				"02f25970f35c98b2281c89e50d0f8564d06b2c2b17e27b3865c9ade0ba40c5d4",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"xshader",
					"gles2_sprite2d_alphamatting.frag",
				],
				"size": 923,
				"sha256":
					"8c38e2c6468404791d3fd4138f852426921786683b5d1e78469a58d86a8c35b7",
			},
			{
				"segments": ["AmazingFeature", "xshader", "outputMix.frag"],
				"size": 7461,
				"sha256":
					"ba92b445d781886819ccd63bbc0b22c947be9a71f7d5cdc0ae7cbf9134a7d12e",
			},
		],
		"controls": [
			{
				"segments": [
					"AmazingFeature",
					"pass",
					"skeleton2DStencil",
					"lua",
					"SkeletonControlCenter.lua",
				],
				"size": 9424,
				"sha256":
					"6cb55f58975882b6d77618eefcdf44b37ae37eb3fde3c534c192e4fd04629380",
			},
		],
		"layout": "fox",
		"needsPose": true,
	},
	{
		"family": "portrait-effect",
		"kind": "body-emitter",
		"effectId": "7399496921808702720",
		"name": "焰火",
		"resourceId": "7008459945590919716",
		"packageHash": "ffa309e32681c1f0f1610a7a21d89273",
		"category": "34207",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_size",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_color",
		"secondaryDefault": 1,
		"extraControls": [
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.5,
			},
		],
		"streams": [ring, ring, ring],
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 5305,
			"sha256":
				"42c1561503f15b5e045fbe17bd38bc12895f9c3f069c9759c5e9da7483178227",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"89ae27345937fc6379417131b373175e",
					"shaderGLES",
					"08d12ed593e0f31f47ff053dbde211cc.frag",
				],
				"size": 993,
				"sha256":
					"c9e32548a2e5b8ae2708f51a02a744a1d55cbce3abb019ece11d31ddb4cf8fa3",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"1e142d55a0c1cd7e1b43321ffdd8d9d1",
					"shaderGLES",
					"3540f7372d7e0df51d307188997e8c4b.frag",
				],
				"size": 1162,
				"sha256":
					"e197613724b2ba95dbd4d7929aa15705ed5997970c6b1c675265063b9e8d9b7f",
			},
		],
		"controls": [
			{
				"segments": [
					"AmazingFeature",
					"pass",
					"skeleton2DStencil",
					"lua",
					"SkeletonControlCenter.lua",
				],
				"size": 10036,
				"sha256":
					"95e0f334e6272940ee150d413fdf6292602d18eb9c6ca9b5f828938ed3e81531",
			},
		],
		"layout": "rings",
		"needsPose": true,
	},
] as const;
