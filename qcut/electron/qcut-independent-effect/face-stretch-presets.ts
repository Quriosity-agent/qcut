export const FACE_STRETCH = [
	{
		"family": "portrait-effect",
		"kind": "face-lens",
		"effectId": "7399492375308963112",
		"name": "拉伸旋镜",
		"resourceId": "7359100199437865506",
		"packageHash": "622b984efe26ce8f50ccb64d75b9dbaf",
		"category": "7728",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_intensity",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_blur",
		"secondaryDefault": 0.4,
		"extraControls": [
			{
				"key": "effects_adjust_luminance",
				"defaultValue": 0.4,
			},
			{
				"key": "effects_adjust_distortion",
				"defaultValue": 0.6,
			},
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.67,
			},
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiExportData.lua"],
			"size": 22024,
			"sha256":
				"5496c3830625c105ef67b40bf14fa02e5f78331178755341e0ff01134d9fe66d",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"263e9d4f377706cf207fd39f636019ad",
					"shaderGLES",
					"8b99bad5395c693aa43d69154a79e95b.frag",
				],
				"size": 4972,
				"sha256":
					"8abdeadda3aeae4a65cb6f4ee87bcf698411aa3cbbd3a6fdaeec562a5d00312d",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"f1d6b75a394244739f573eecd7f7effc",
					"shaderGLES",
					"bfe90df8831c5f2f31f475c2224904e0.frag",
				],
				"size": 5483,
				"sha256":
					"c8fddd41df189f97a88e639775cfa09c5682e5818be342a53cfc1a6e0b3e8547",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"01150506945cfa24cac8845c0dcd94a8",
					"shaderGLES",
					"c80240b27c692e02e624fe830140cd2c.frag",
				],
				"size": 1979,
				"sha256":
					"be634fa13d62d68621c6c81f3fdb9ab2c7153db8d04ebebeb0fceb938fdec440",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"86891573c4ba7eede4c52d9d712f1a30",
					"shaderGLES",
					"a8f40da02ea3110b30349d91c0bb26c2.frag",
				],
				"size": 1327,
				"sha256":
					"c96f5070e2618437861cf0b73711aeb738578017640e575b654533c770e753f6",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"9430d4356d7e05802e63c6bdb2c00f72",
					"shaderGLES",
					"1df36db8ff57c31797c621d14adde101.frag",
				],
				"size": 1327,
				"sha256":
					"3282ec1a576c3c6188c8d516a2ad5ad44da28e1ba455bac0a03232dfce91bbad",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"ae4a7bdbf24f1025b0eebce8efc69257",
					"shaderGLES",
					"713018cc103de0f44e410e7dd8def56d.frag",
				],
				"size": 4826,
				"sha256":
					"165faca00364d817d89bce93540601bc90646a4376575d69733c25870424295f",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"cab1e320d38a9113fb7ef9254727ccf2",
					"shaderGLES",
					"d9b20d7aa80180e8459e0dd907a2b70e.frag",
				],
				"size": 1979,
				"sha256":
					"cd6c4cf446c98f9d4902ca9f2702ae4cfe55d0362a74d7e5b3c281d4051c60b5",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"8a755ec13195a92cb072cc5450b581ff",
					"shaderGLES",
					"9270396985fbdb5f1b602963e2fa51b3.frag",
				],
				"size": 2308,
				"sha256":
					"de5b811dd983912274941b20956855fd685f691df53716a46823db32a027f153",
			},
		],
		"layout": "stretch",
	},
] as const;
