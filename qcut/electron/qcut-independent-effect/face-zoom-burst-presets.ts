export const FACE_ZOOM_BURST = [
	{
		"family": "portrait-effect",
		"kind": "face-lens",
		"effectId": "7399494539288792372",
		"name": "快速变焦",
		"resourceId": "7281494629483024952",
		"packageHash": "6d26dc37ae12d4ee0165850d702c227b",
		"category": "7728",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_luminance",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_filter",
		"secondaryDefault": 0.3,
		"extraControls": [
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.3333333333,
			},
			{
				"key": "effects_adjust_range",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 0.285,
			},
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "src", "AE.lua"],
			"size": 1689,
			"sha256":
				"55ee0a1a323bbe64d97bce41565c11c09d7f526919b671f4bda00f2bb87c6a78",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"3b402b0feb2f5187cb2fa5763022a11e",
					"shaderGLES",
					"874fe933f0d4b4761674db5dde77d6db.frag",
				],
				"size": 321,
				"sha256":
					"cdd44908ee7f8884bc8c3996cf8c1237488b1d8012e6cda21802e0da018e6d18",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"763c1fa0db43139be186ad9884fb866c",
					"shaderGLES",
					"2c9fcdd3d255595b4880783aaa1582e6.frag",
				],
				"size": 321,
				"sha256":
					"cdd44908ee7f8884bc8c3996cf8c1237488b1d8012e6cda21802e0da018e6d18",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"b64e4995b114dd6f0b2b74dd5a3b80c6",
					"shaderGLES",
					"96aac0ddd6afbddb7107f60b298f62c6.frag",
				],
				"size": 2706,
				"sha256":
					"cf5c3249e3a05130f03c4ea09ce421d7d23d67b5c662fffb9a8d661d1a39e57d",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"6fcad267343e58eeb27b0428ee5d2b90",
					"shaderGLES",
					"e3c7f3b237d93e1c6697a8f5307fd056.frag",
				],
				"size": 3943,
				"sha256":
					"7d025e52fd0b01e3dfb94351e4afe5e36495a401bb9d435ed196d04e1274d9ff",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"09f4ba4812c9381b7914aebb70c05ecd",
					"shaderGLES",
					"2a676367d536c5f85d43c16eed6f97bb.frag",
				],
				"size": 1372,
				"sha256":
					"20e1c99edcceebeb906b93e099a9008ca705f4d69d11f6c86274961d3c5628d4",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"118be26d48785a216e62308c3ba8a03e",
					"shaderGLES",
					"387fea4418cded05b3592af7461e6583.frag",
				],
				"size": 7276,
				"sha256":
					"da7b8cd9c1840275c03d699acdd4666d23328b3da4013349c869fdba3a6b2dba",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"e93726fbc8ae573fb9adfa1a7e966a13",
					"shaderGLES",
					"cd6cc33835fbc92540c8a98cb88a5c49.frag",
				],
				"size": 1719,
				"sha256":
					"6d141865891ed669c557e86b9ff3cdbd1bb23738135d67f31b9fb6dff6de4b73",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"0bc531e403d52932e99585a6b1e393ae",
					"shaderGLES",
					"d27b9f841f81a8cba8e2fbbd1e89688a.frag",
				],
				"size": 154,
				"sha256":
					"2efab1cbb161c56a1487dd6462aa423a3d9c5b223676da4ef4bc9367796033c7",
			},
		],
		"layout": "quick-zoom",
	},
] as const;
