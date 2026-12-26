export const PORTRAIT_CLONES = [
	{
		"family": "portrait-effect",
		"kind": "portrait-clone",
		"effectId": "7399498277172841728",
		"name": "分身ll",
		"resourceId": "7207269616299545149",
		"packageHash": "a42da906cd114315f798ba59b1692264",
		"category": "40521",
		"vip": true,
		"defaultDurationMs": 800,
		"requiresMatte": true,
		"slider": "effects_adjust_vertical_shift",
		"defaultValue": 0.3,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0.62,
		"extraControls": [
			{
				"key": "effects_adjust_range",
				"defaultValue": 0.4,
			},
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.55,
			},
			{
				"key": "effects_adjust_horizontal_shift",
				"defaultValue": 0.3,
			},
		],
		"layout": "fan",
		"short": 360,
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 7857,
			"sha256":
				"8e2c11c40d3aeedb36dbcc56e6a666ce2db01bea8078b7e235da5eb9cf92de4b",
		},
		"shaders": [
			{
				"segments": ["AmazingFeature", "xshader", "gles2_yvsong.frag"],
				"size": 3931,
				"sha256":
					"6b13f7070cc89ac8e646fc761ce4f5a920aacb29d346a7f32eef693c2f708010",
			},
			{
				"segments": ["AmazingFeature", "xshader", "result.frag"],
				"size": 539,
				"sha256":
					"9eb388ed107ca07387bfde9dbad128ec731fe8c3e02d2c3fe43e78ba3182b3df",
			},
			{
				"segments": [
					"AmazingFeature",
					"effects",
					"GaussianBlur",
					"MatAndShader",
					"GaussianBlur.frag",
				],
				"size": 1634,
				"sha256":
					"57a8a036e598eef0e1c23fdfedacdc257bc3248bf16c18c9b63825cf89cd6ffd",
			},
		],
	},
	{
		"family": "portrait-effect",
		"kind": "portrait-clone",
		"effectId": "7399498615451815168",
		"name": "幻影平移",
		"resourceId": "7259667629357404730",
		"packageHash": "f9bf08d901d60452c8e5e427b3b604c5",
		"category": "40521",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_rotate",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_speed",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_blur",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_filter",
				"defaultValue": 1,
			},
			{
				"key": "effects_adjust_background_animation",
				"defaultValue": 0.5,
			},
		],
		"layout": "slide",
		"short": 128,
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 3884,
			"sha256":
				"4552e073b91b7530e35065901a8d995158998b04c001f3f54cfbe8171c20a84c",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"f6f29b54b9e408d131a6bf0fb24e6a30",
					"shaderGLES",
					"cc9cde1e90216438a3f8436d56cfac30.frag",
				],
				"size": 1373,
				"sha256":
					"d489cabef6853129bed48ae23b97ed0fe0b28b9f7fbc67b3b49bf42ced3e8cda",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"996449355fb840f04fe2c68482e897ce",
					"shaderGLES",
					"b81430220ea5e32dc1d21bd088b6e5a9.frag",
				],
				"size": 1667,
				"sha256":
					"f08bf33c0d081634459485cc38833953a7b27ad7f33108513d7db62b9fdaa187",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"2eddee79daa5a7ee177f06e5e0553500",
					"shaderGLES",
					"8f2161c7bd4d08b8d1544a4baffc99f0.frag",
				],
				"size": 1662,
				"sha256":
					"4c181eeecae053ba8e250ba7b76d1ee860a795331cc9103ff00fbd4dc6e4b565",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"2d49dacac1dc640155a375d003e81eb9",
					"shaderGLES",
					"21b1d15edc4dfdddb622f8007a1d39bb.frag",
				],
				"size": 333,
				"sha256":
					"003a0e722681319357f9c0f10cbfe7d60cc9b7e48c464647f1962dacbed3b70a",
			},
		],
		"images": [
			{
				"segments": ["AmazingFeature", "image", "filter_bg.png"],
				"size": 89536,
				"sha256":
					"ff88c1789ec427e5aa4c4ecb01fc5a90930d605b109ff1f68289bb8b7abdde57",
				"width": 512,
				"height": 512,
			},
		],
	},
	{
		"family": "portrait-effect",
		"kind": "portrait-clone",
		"effectId": "7399497040964685091",
		"name": "旋转分身",
		"resourceId": "7259667753731101244",
		"packageHash": "b13251043e1d3a1e8c329159adf0e0fc",
		"category": "40521",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_range",
		"secondaryDefault": 0.3,
		"extraControls": [
			{
				"key": "effects_adjust_blur",
				"defaultValue": 0.4,
			},
			{
				"key": "effects_adjust_background_animation",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_size",
				"defaultValue": 1,
			},
			{
				"key": "effects_adjust_number",
				"defaultValue": 1,
			},
		],
		"layout": "radial",
		"short": 128,
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 50651,
			"sha256":
				"769eb7c5c3680f98d907970d7c8118942551f707a5b75349fe38540230af1658",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"f1c9a1b0e3b4cb965e1f3845f1ef33c8",
					"shaderGLES",
					"e070a2e8cd1550daa2e8fd6e9c87a7bf.frag",
				],
				"size": 1580,
				"sha256":
					"55bd271f4f228aec261b7f72a2d505642014c83bf4c92b6a0458d6d875d9e7a0",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"b2042ce958983dc47643bc7cf89c4e29",
					"shaderGLES",
					"7d5cdd7c9617ebed6216a9c5ae4ef8e1.frag",
				],
				"size": 263,
				"sha256":
					"d92e622d9c02411d0a15683b92af23bea1e866c06d1603fdcb73840e41f682d8",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"92fe13a3a1aa018973541f05b5bb3c49",
					"shaderGLES",
					"3d7de95b82b49ee03edc20ca055914b3.frag",
				],
				"size": 969,
				"sha256":
					"8a1e42bcb52920f63adff523e4319b88e971b7a527367a269b2399ace83f81fc",
			},
		],
	},
	{
		"family": "portrait-effect",
		"kind": "portrait-clone",
		"effectId": "7399499025621191971",
		"name": "分身 III",
		"resourceId": "7281245666309837349",
		"packageHash": "9e7dada07cd93c842967a0c4c83ebfd3",
		"category": "31759",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.3,
		"secondarySlider": "effects_adjust_blur",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 0.5,
			},
		],
		"layout": "twin",
		"short": 360,
		"script": {
			"segments": [
				"AmazingFeature",
				"effects",
				"lumi_matting",
				"lua",
				"SeekModeScript.lua",
			],
			"size": 16979,
			"sha256":
				"cb543a78e2db243320d9726f9e7d7c50835773542468e540b58d5beeb1c5b5b4",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"7afb524c25f4d2ce106cbbbf8bf6304f",
					"shaderGLES",
					"bb8b673490315e9052c4f43e7a0d6740.frag",
				],
				"size": 2228,
				"sha256":
					"b179b225788647cab4bd7424826e05d13e34d8c2e70949c723ef723057753aa2",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"1b4c5363435765331f836584536bc9c4",
					"shaderGLES",
					"c5b3a56aa31680fdf5f617328e1473c2.frag",
				],
				"size": 2628,
				"sha256":
					"0f91c53369743d885d2b02be03e10a440244b1a6d655af425490f16b09776d24",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"6f29b6645c0da4056a12f69a6f478566",
					"shaderGLES",
					"01f0763cf95d92b5ef7a822409e47720.frag",
				],
				"size": 634,
				"sha256":
					"a18c35c6858cac365537b63d82ff1ba0e44525c43d059cfb33f7efdd12994493",
			},
		],
		"images": [],
	},
] as const;
