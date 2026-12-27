export const FACE_FILM_PROFILES = [
	{
		"family": "face-prop",
		"kind": "face-mask",
		"effectId": "7399495851388751156",
		"name": "磁带DV",
		"resourceId": "7101987162526061070",
		"packageHash": "11592ddc9f97404b7e3ca22e150ab6c5",
		"category": "5913750",
		"vip": true,
		"slider": "effects_adjust_sharpen",
		"defaultValue": 0.3,
		"secondarySlider": "effects_adjust_blur",
		"secondaryDefault": 0.4,
		"extraControls": [
			{
				"key": "effects_adjust_size",
				"defaultValue": 0.1,
			},
			{
				"key": "effects_adjust_color",
				"defaultValue": 0.6,
			},
			{
				"key": "effects_adjust_texture",
				"defaultValue": 0.3,
			},
			{
				"key": "effects_adjust_filter",
				"defaultValue": 1,
			},
		],
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"layout": "analog-tape",
		"mesh": {
			"segments": ["AmazingFeature", "mesh", "mask_faceuv22994_mesh.mesh"],
			"size": 45481,
			"sha256":
				"5aba59e4c8c2a4bba649004741bf4547708d01fd5e4cfb5a11fa75c063d77d4d",
		},
		"scripts": [
			{
				"segments": [
					"AmazingFeature",
					"prefabs",
					"blur_chromatic_amazingfeature",
					"lua",
					"SeekModeScript.lua",
				],
				"size": 2077,
				"sha256":
					"27aef3712f9a346e5ba0f431f8ff74cad07b6d573e9018ecc432855f6b164b9b",
			},
			{
				"segments": [
					"AmazingFeature",
					"prefabs",
					"find_edge_AmazingFeature",
					"lua",
					"SeekModeScript.lua",
				],
				"size": 1416,
				"sha256":
					"78704cb72a1a043e62bb8edc42fc86e6bdb58d7e10befc670c16741f871afa15",
			},
			{
				"segments": [
					"AmazingFeature",
					"prefabs",
					"low_quality_AmazingFeature",
					"lua",
					"SeekModeScript.lua",
				],
				"size": 3478,
				"sha256":
					"2fc0898e6bec131dc22d2c9b4116ba43c27845ac25c2955530ee5a9e28579c50",
			},
		],
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"a66e283d12be780744a2473364440ebf",
					"shaderGLES",
					"4f2038c3502c9f809b94e661f7280933.frag",
				],
				"size": 1079,
				"sha256":
					"283cad88db2ac3d844a2e6af5b364e9a1ecb4e77352539a3d169c3b7da647398",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"73044cc274617b0225a5a7a9f5fe8bd5",
					"shaderGLES",
					"566186b4b411b7070a2c60dabbcd6f1a.frag",
				],
				"size": 4851,
				"sha256":
					"1595f4ce547e883d6fcdf309af817f7b3b32e51c25e4db7f84bc27fabf04a419",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"838a479cb73cdd04c56fd2c5c565100e",
					"shaderGLES",
					"a5f32568f0e01288aec9118b1c69ca3e.frag",
				],
				"size": 1723,
				"sha256":
					"1246893f30d08c3c7cccb084b8b05163e8812d39ecf9974471e99e8d076227e6",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"97ef2c8aba904c1700c0095bb12c4d5a",
					"shaderGLES",
					"a82f3e12770bc42ea37e97c887bd908d.frag",
				],
				"size": 1661,
				"sha256":
					"a4f5d5900779819faea2ff336bf43f4dc7f59d8c3b67827d17c95d5ef55cfe1d",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"04dbb48cc033f4716eb28551c71b5981",
					"shaderGLES",
					"c0f91b5e82bae61cf573291499f39ebe.frag",
				],
				"size": 2151,
				"sha256":
					"fcfc42af7b497c835264914203d45a234f4d6a1bd9a3521342a55ff753860e94",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"96047ff27786ec1f2e1cb898995c2183",
					"shaderGLES",
					"c893edf33c581e9ed4e991aa1f59c7e5.frag",
				],
				"size": 496,
				"sha256":
					"14a4ed3b535fa575127bba14448a61ada86f5936dbefd8e9b0693ee1ea599d38",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"9903ca83a5156fbf88f051bffe522262",
					"shaderGLES",
					"c8f02b58607374bafb6e53277dbd4d8f.frag",
				],
				"size": 2217,
				"sha256":
					"2f72a70b2c8cadbb479b02dd925ba1048fe68ecfb9f6185990b8740b9c84918d",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"9371d9f3ea6884b5752fc7b1b85f4e0e",
					"shaderGLES",
					"ff4eef56cbbaa32d756658b3c25168f8.frag",
				],
				"size": 1872,
				"sha256":
					"4c2128a93a311b34c057937c498d164611116f913f959423c0902f2441f8de7d",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"c964e35f7e69cd9f41c267887efd2157",
					"shaderGLES",
					"087420a191441589f10c0f37313c6555.frag",
				],
				"size": 1166,
				"sha256":
					"f6f83bc5dd42bef30e81e361a26b20f5ea4b44499184e240380b2225662b14fc",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"d8e2c2c04c5e4c17d11a17e9e96197c0",
					"shaderGLES",
					"3fbe37bd410cbf8247a860b37f44f241.frag",
				],
				"size": 1136,
				"sha256":
					"ae0ecbe822c0087451d53440b8de515389d0ff4fcf17664cd0a31bc9919a5859",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"3ed9124d0d9eac58bb63129e3220e422",
					"shaderGLES",
					"1ba2683efd3a7f2e61def93da3aa955d.frag",
				],
				"size": 2124,
				"sha256":
					"3435a5ffcb0b1b7e038fdf558af190379966f083aaa102b622760b01320a23b6",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"2ba7dd7c33a4cb082c59c347e827b21f",
					"shaderGLES",
					"b3662d40bfe1cd58f1de87ab7aaee076.frag",
				],
				"size": 372,
				"sha256":
					"3de8c31ced4c76d8c5d45686408945e27de54dc4593445d0aef9493fb1480b62",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"14193d71c6c3bc9ecac92dbd7f067a73",
					"shaderGLES",
					"6f21b18ff9ad68718e984f3f516cda47.frag",
				],
				"size": 886,
				"sha256":
					"ac9bbf3c7fb05d04db874308eda7404c2e60cf342cd877d3f34e8a0b236a723a",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"4d4450aeeeca8f1873a55a17b4ee6718",
					"shaderGLES",
					"e921464e54ff3e67a8d76c3d51236005.frag",
				],
				"size": 1401,
				"sha256":
					"dd2498d6587f46e0921f87613c2026917e88ea561fb1e1b390859d4c02116e85",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"3626e66e7c9734784c9f73cb106a661e",
					"shaderGLES",
					"e9246226f238d283c2af3fb3dd4483e4.frag",
				],
				"size": 828,
				"sha256":
					"7cf0c6bda9fadc907580d1263aa8c0c7c7a584979a6e6970bb358c066c429854",
			},
		],
		"images": [
			{
				"segments": [
					"AmazingFeature",
					"prefabs",
					"find_edge_AmazingFeature",
					"image",
					"mask15.png",
				],
				"size": 9055,
				"sha256":
					"d2de39f3a38604f4441a38ac54b5ebc89f535874963879c40601b32f3fb38344",
				"width": 300,
				"height": 300,
			},
			{
				"segments": ["AmazingFeature", "image", "newfilter.png"],
				"size": 307651,
				"sha256":
					"2fcab5c7528a9b3c2085401e9f1a74201ff0dc8800277c9d1518910588cfb09b",
				"width": 512,
				"height": 512,
			},
		],
		"streams": [],
	},
] as const;
