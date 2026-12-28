export const AUDIO_CURTAIN = {
	"family": "portrait-effect",
	"kind": "audio-curtain",
	"effectId": "7533162049044516105",
	"name": "虹幕穿梭",
	"resourceId": "7533162049044516105",
	"packageHash": "c26002c5b62b3cb42f6eebe32cb89518",
	"category": "39654",
	"vip": true,
	"defaultDurationMs": 3000,
	"requiresMatte": true,
	"slider": "effects_adjust_intensity",
	"defaultValue": 0.65,
	"secondarySlider": "effects_adjust_size",
	"secondaryDefault": 0.35,
	"extraControls": [
		{
			"key": "effects_adjust_luminance",
			"defaultValue": 0.5,
		},
		{
			"key": "effects_adjust_rotate",
			"defaultValue": 0.5,
		},
		{
			"key": "effects_adjust_color",
			"defaultValue": 0.6,
		},
	],
	"script": {
		"segments": ["AmazingFeature", "lua", "SpectrumManager.lua"],
		"size": 24582,
		"sha256":
			"65337b4781e93ffb17a49639cba75025814da2738c68844fc11f9652170f6ac1",
	},
	"images": [],
	"shaders": [
		{
			"segments": [
				"AmazingFeature",
				"xshader",
				"shaderLib",
				"shaderGLES",
				"d81715a021295173a82a629416142fca.frag",
			],
			"size": 408,
			"sha256":
				"260d85fc6ab8253359f4b2a350985219eea9e1f5d82fd7a253445e7232586eaa",
		},
		{
			"segments": [
				"AmazingFeature",
				"effects",
				"LumiGaussianBlur",
				"xshader",
				"shaderLib",
				"shaderGLES",
				"fb87d49c516c36d90d1c3bd5cd8dfdc4.frag",
			],
			"size": 4258,
			"sha256":
				"a421be36a6b9f7bfe78c3aa97e0454eef148c0ae5409c96ad288d85ae0014bd4",
		},
		{
			"segments": [
				"AmazingFeature",
				"effects",
				"LumiGaussianBlur",
				"xshader",
				"shaderLib",
				"shaderGLES",
				"3cdb1c4f5b7f78cd677e4d9e4208c2f6.frag",
			],
			"size": 4348,
			"sha256":
				"09c32dd22df632c956da6fb5c224aa5eecb34597b273f56c42b5cd1bc40368ff",
		},
		{
			"segments": [
				"AmazingFeature",
				"xshader",
				"shaderLib",
				"shaderGLES",
				"55161d1c0810f675761b6083699f2a4f.frag",
			],
			"size": 3614,
			"sha256":
				"b21b667e1afe6018ce67c6e67addd3b214c92fe92a27eb7e3ba4aa9fdf82c460",
		},
		{
			"segments": [
				"AmazingFeature",
				"effects",
				"LumiExposure",
				"xshader",
				"shaderLib",
				"shaderGLES",
				"67c37d63b6641470e23746fa4ea19d70.frag",
			],
			"size": 1584,
			"sha256":
				"fc454c49d1062b25b97d24ff533183c95542b70c9aa4f9d77ca4bf217b008658",
		},
		{
			"segments": [
				"AmazingFeature",
				"xshader",
				"shaderLib",
				"shaderGLES",
				"f9cc2c0302d666e3684f62da22796b3f.frag",
			],
			"size": 5662,
			"sha256":
				"9a8bb44aad0f4ea673513899d477182412b9710f03c5ad562cc3bbe828d57fce",
		},
	],
	"controller": {
		"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
		"size": 3429,
		"sha256":
			"6c7d26f8ca3861b6139181c26b45e120ab4490345214b6583531ad585abd8b1a",
	},
} as const;
