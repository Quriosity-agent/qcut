export const FACE_SPIN = [
	{
		"family": "portrait-effect",
		"kind": "face-lens",
		"effectId": "7399495847743851791",
		"name": "旋焦推镜",
		"resourceId": "7351324357425107519",
		"packageHash": "4c550c229e551f08e535e1e09ad073ab",
		"category": "5913750",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_intensity",
		"defaultValue": 0,
		"secondarySlider": "effects_adjust_blur",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_luminance",
				"defaultValue": 0.6,
			},
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.33,
			},
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiExportData.lua"],
			"size": 4285,
			"sha256":
				"c14695af2ed1d9fe2aed55b613b10aac1b013240e14289abc7de8f6dfd97a9d0",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"923253a043b389631de5397d5ce7ba2b",
					"shaderGLES",
					"c337acd95e505de4a45a0d9c3cf10e95.frag",
				],
				"size": 4142,
				"sha256":
					"f966364c7a21e6465ce97412e5d926ac0f75eacfabb29de4ed6aec01d26e2eb4",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"4aafcace3f527e572bea1c69b63d3ea0",
					"shaderGLES",
					"137238efa474556df5dbf16013589121.frag",
				],
				"size": 900,
				"sha256":
					"2adccea9b1853c37341ab1c5c11cd6722a36e7b98a0c64590f2edfad03eb8cf3",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"36fbc7ee9e911702d322abd2e5995f0e",
					"shaderGLES",
					"abd5db3a24e63f05b2997202ff46595e.frag",
				],
				"size": 5129,
				"sha256":
					"a901b3cf4c1b08b4dffcffe79d58ae345a1fdc9f2317561160d478ec582862a3",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"e30fad1d5f861759b2d6dd8daa58156c",
					"shaderGLES",
					"cdbad76dd499e688ef17c9d0e50ece82.frag",
				],
				"size": 1685,
				"sha256":
					"b4a2acd999703925439152af18cf4d47eaca8b07e06bcd59cf11a71024489086",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"4bbc03fd5220e49abca1ebc74dfdd6e0",
					"shaderGLES",
					"c2b020921f97f27e40ec936cbb07c394.frag",
				],
				"size": 1439,
				"sha256":
					"60d90b513832f42a5e88840f3e5cb5e1e4f887f5f97be3af73f10d02dd7d0a29",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"2ffce40a9ad54f2966205d1824286d78",
					"shaderGLES",
					"7e2c9bf71e2fcbdb4512c7e022d6f0dd.frag",
				],
				"size": 1388,
				"sha256":
					"e54e098cf33ab3709c10f45259e043b215a505a7f1ed78dd9af53274efe82e85",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"49ce046e9cbf5aae34e3776b9ed3d9fc",
					"shaderGLES",
					"e679c573355d9221e7f6a90b61ce6dfa.frag",
				],
				"size": 4358,
				"sha256":
					"706278d6ead87ecc5eaf403c023f6442ce18fba9f0ebc64b32a3c598df089226",
			},
		],
		"layout": "spin",
		"controller": {
			"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiManager.lua"],
			"size": 25116,
			"sha256":
				"13a9ce7032e4fd77ee6c90ebbc1b9d50fd54202e5ff2a136647a7ee21b4d0b5f",
		},
	},
] as const;
