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
	{
		"family": "portrait-effect",
		"kind": "face-lens",
		"effectId": "7399496502328020239",
		"name": "色差震闪",
		"resourceId": "7355109046694711871",
		"packageHash": "ff2678eb9a2d60f579b223bbe1f9f042",
		"category": "5913750",
		"vip": true,
		"defaultDurationMs": 2500,
		"requiresMatte": false,
		"slider": "effects_adjust_intensity",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_vertical_chromatic",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_blur",
				"defaultValue": 1,
			},
			{
				"key": "effects_adjust_background_animation",
				"defaultValue": 1,
			},
			{
				"key": "effects_adjust_luminance",
				"defaultValue": 0.6,
			},
			{
				"key": "effects_adjust_color",
				"defaultValue": 0.3,
			},
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.33,
			},
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "LumiFamily", "LumiExportData.lua"],
			"size": 61050,
			"sha256":
				"017772a7e62004cf7a26ea498aeb29f7f614ff8bba353dcf74d45f3dc788e4a6",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"b96595668a66c6d0de46de6089fb10ab",
					"shaderGLES",
					"dd3e98cd05dc113503036bc5be78d174.frag",
				],
				"size": 3224,
				"sha256":
					"a82e15f86471a59e897eae11f4aabfb1ccdf8cc8ea924059172335a2317ac9e9",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"35e8cb2f2453be83a962b685b3503d2f",
					"shaderGLES",
					"95522741eaca72bedb4872a4d6ac413e.frag",
				],
				"size": 2092,
				"sha256":
					"5eab94039ed9ebc1e57bf7f93ec3a2003c598579a4c88bbf72f58825d903f36a",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"3250f82500224e859bf471c870e97f6f",
					"shaderGLES",
					"35f3ab7614f21966c89f0085f14b8220.frag",
				],
				"size": 2839,
				"sha256":
					"5c9ebb0c82bd32bc1bee284127d07f99b7f07362a88b54358c4f6798aaf45be0",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"75e06bd8e310972c62f7dd5ff73fa33c",
					"shaderGLES",
					"939d4903580ca8a8f129feed0be353c1.frag",
				],
				"size": 3300,
				"sha256":
					"d71942fa65536acc465791b0bc4cac1739195b63ba6b276dc70b9d85a7457d31",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"53f3583c1ca5b3f5754533204a184eaf",
					"shaderGLES",
					"23d7fc4c99f372a24b8b6e9646968f11.frag",
				],
				"size": 686,
				"sha256":
					"ff6ada0bddb6b1459deb0ce57b3003ddccdeea2bdfc888f26f91fd96383256aa",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"b257da59b3f7c8677988ac56cd155305",
					"shaderGLES",
					"34e89cf972274ac6ce1ad6e25afe1fc6.frag",
				],
				"size": 311,
				"sha256":
					"d02c06f4274b7d66d46ef4e10dde3e2057ceb3833c8433cb95652608aa5f1237",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"7c9e102574e621a963816b89619a4407",
					"shaderGLES",
					"30143e58483a974c02e01f2b4ca207b4.frag",
				],
				"size": 3351,
				"sha256":
					"fa7e3247ed3faef9abc6a0a0a80b8d9747e6334ae68ade8f3ba34f79fac59127",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"0d097e1a768f7ad601a56166cc50b3f7",
					"shaderGLES",
					"393dd43cf4eb0bd8b8bdd78680b31e57.frag",
				],
				"size": 3351,
				"sha256":
					"9a9767111df5ebf7e2294ff46191263211acba225a4e29fbde8cd9c340329445",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"79d649da25144c7f60fa82f4cf939ba3",
					"shaderGLES",
					"60b3e91edfafbcd9ede205c3373daa69.frag",
				],
				"size": 344,
				"sha256":
					"20545d7a9bde381ce8b9cdb232757d7dfe154205322b45e372268e12e7971562",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"884743e4a907fc5831227100189554a8",
					"shaderGLES",
					"335fb018ccc0a86c075d36699b2f3f32.frag",
				],
				"size": 1077,
				"sha256":
					"9f6705aac56a7a6c3cace905cae04b600d9e9cd5827e5b307c88a1638d3894ee",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"aa8243119430b89e1e6c198e4dc72db5",
					"shaderGLES",
					"bc5272abd4b99719476e93ed8956e593.frag",
				],
				"size": 2619,
				"sha256":
					"2bdefabc3d3dec5aace43fae861aaeb58a96344912fb4ba32a52aa6a773e5ab2",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"7f6064e7152fc19469a498eeef563202",
					"shaderGLES",
					"280d00562fdfe4bace82ea3df5883824.frag",
				],
				"size": 2598,
				"sha256":
					"e4f743995f2ab4c03d1f6a86f8e2a2c65d9d8ba73f9c6e4744b46921f8082fc5",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"31215b6d74fc888ae157adec6e2b68ce",
					"shaderGLES",
					"9724e513f2636f35b1cb357e52cc290b.frag",
				],
				"size": 2619,
				"sha256":
					"06bddd377d73c8a958ba337a763e12b26751fad9e82cd44b6af4a66b6d22caf4",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"009f935fdd92a0355dd2e6b8dae94a9b",
					"shaderGLES",
					"b2bb0bd7951bd95ee2219cca85c47335.frag",
				],
				"size": 2598,
				"sha256":
					"6c96ef3de0c32c2336903e9949b82eb89dd1ea0d6b95fb069023dbe9ff872360",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"8f772d92c171aa49a0bd97e25a146933",
					"shaderGLES",
					"13bf9bf51066bcb89cb2e1a505bb2d3a.frag",
				],
				"size": 3098,
				"sha256":
					"0eabd3d8bc9c0a0f655c6ab3181b54b8b0beec354f938c38dcc7b9429deabbb3",
			},
		],
		"layout": "chromatic",
	},
] as const;
