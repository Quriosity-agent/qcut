export const LASER_EYES = [
	{
		"family": "face-prop",
		"kind": "face-eyes",
		"effectId": "7399498450905173283",
		"name": "镭射眼 I",
		"resourceId": "7106778448344912421",
		"packageHash": "99621787c8bef0ae5c6e1a41e11cab59",
		"category": "34205",
		"vip": true,
		"slider": "effects_adjust_filter",
		"defaultValue": 1,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 1,
		"extraControls": [
			{
				"key": "effects_adjust_color",
				"defaultValue": 0.9,
			},
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.5,
			},
		],
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"layout": "laser",
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 10187,
			"sha256":
				"1ceaba5a020f1f61eb1479399ebd1ee6fcb19648797fa84eaf48b4a6f34e645c",
		},
		"mesh": {
			"segments": ["AmazingFeature", "mesh", "eye_part_faceu2992_mesh.mesh"],
			"size": 35241,
			"sha256":
				"5a32fe48627529f1188b06b2bcd14ae4910c9c866c3b1e4ab99e404118f74cca",
		},
		"images": [
			{
				"segments": ["AmazingFeature", "image", "eye_around_makeup.png"],
				"size": 87425,
				"sha256":
					"b316eed648cca6f0505fceaf8103530f91fa915f9d593584d3376cf4691d2da8",
				"width": 900,
				"height": 460,
			},
			{
				"segments": ["AmazingFeature", "image", "eye_white_makeup.png"],
				"size": 17795,
				"sha256":
					"4921e664dae99edd1354fb917910ab9974f2e71e0216c7e85d32d962cb6a513b",
				"width": 900,
				"height": 460,
			},
			{
				"segments": ["AmazingFeature", "image", "filter.png"],
				"size": 247943,
				"sha256":
					"bf07eb3e12b8b1bf96b1708aef8bc959b66a47233c8e8e8bc4895324a5f37b91",
				"width": 512,
				"height": 512,
			},
			{
				"segments": ["AmazingFeature", "image", "heart.png"],
				"size": 7779,
				"sha256":
					"059816664223207b67f0db638ab3a826085fa377fcc5c3b528bdcd696afc1445",
				"width": 128,
				"height": 128,
				"straightAlpha": true,
			},
		],
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"92904cd5b7d7c53ffdb0af5d004f4803",
					"shaderGLES",
					"51db9c25864446bbddd4bd09581a59c1.frag",
				],
				"size": 2756,
				"sha256":
					"b890829f72aef7b13a614483b853cb263c74cd3b8fd5805a8d2ea04af550fea9",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"78d62c93fbfdae39cc157ffb35a6b8c3",
					"shaderGLES",
					"4a079d818ee3f8bd5f74f94c630e662a.frag",
				],
				"size": 796,
				"sha256":
					"095b035fbc62b94d1d3590d26985d73d982ec53bf8d1caf463fdaa0f3d51c3c6",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"3317b974a59e6efb1449f6f3a7c8ce77",
					"shaderGLES",
					"8d13f5d6a1a93531671792b358178f25.frag",
				],
				"size": 1908,
				"sha256":
					"bb86b748163981665e0ab4ad5a105c3ce9f5fdaf678afad8b01c01607a77e103",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"9c60e2c44c6d7a6deb0720d489ca5d3c",
					"shaderGLES",
					"68fb6f1d9bb1e54803ae022d779a860a.frag",
				],
				"size": 920,
				"sha256":
					"d49794d6ca6cc6573b8fe9b3d63bc4bf6895dfbd835975e769b9728b48779e7f",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"bc47df7552a8ad76f423ebd66632f53c",
					"shaderGLES",
					"ae7b1b4d919aef7834214edf2b3625cd.frag",
				],
				"size": 5205,
				"sha256":
					"0d571519f581e813c4f4f4abd2d420cf0e9b90977ad266a696478edcab9a338b",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"98c6aeb1745815bd9cea35bf5daafd5b",
					"shaderGLES",
					"e9a6b8e4908afc82ab55d67105fa6723.frag",
				],
				"size": 181,
				"sha256":
					"7ba52bfd937aaa0b0dd893f844ac21ba2bc223af880fae347f42dd0e85c39d7d",
			},
		],
		"streams": [],
		"laserStyle": "hearts",
		"sceneDefaults": [0.704, 1, 0.903, 0.51],
		"surfaces": [
			{
				"segments": ["AmazingFeature", "mesh", "Cylinder_2.mesh"],
				"size": 117363,
				"sha256":
					"6f26c0b17ea5f7b9544ebfb58f4bf7b068139ca2ecd4702d007de3776615619a",
			},
		],
		"dependencies": [
			{
				"segments": ["AmazingFeature", "main.scene"],
				"size": 60593,
				"sha256":
					"be3d895eb20da5cb9d199879063760dee5cf0c2fc3c2c28ee6fccaf1ef90d90f",
			},
		],
	},
	{
		"family": "face-prop",
		"kind": "face-eyes",
		"effectId": "7399498415849180431",
		"name": "镭射眼 II",
		"resourceId": "7106778621326397983",
		"packageHash": "ede205a36e4fad2ba2755ec6c65998c9",
		"category": "34205",
		"vip": true,
		"slider": "effects_adjust_filter",
		"defaultValue": 1,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 1,
		"extraControls": [
			{
				"key": "effects_adjust_color",
				"defaultValue": 0.62,
			},
		],
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"layout": "laser",
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 8811,
			"sha256":
				"c73a01bfd35ffc6980bfd215dd11c63553e4e8c4bd4e3d8e5da03445743ec7e6",
		},
		"mesh": {
			"segments": ["AmazingFeature", "mesh", "eye_part_faceu2992_mesh.mesh"],
			"size": 35241,
			"sha256":
				"ab85d3652b718a5b48d9c8a191b02ca436177124d3a4d84d9dfa8752af8eff7e",
		},
		"images": [
			{
				"segments": ["AmazingFeature", "image", "eye_around_makeup.png"],
				"size": 87425,
				"sha256":
					"b316eed648cca6f0505fceaf8103530f91fa915f9d593584d3376cf4691d2da8",
				"width": 900,
				"height": 460,
			},
			{
				"segments": ["AmazingFeature", "image", "eye_white_makeup.png"],
				"size": 17795,
				"sha256":
					"4921e664dae99edd1354fb917910ab9974f2e71e0216c7e85d32d962cb6a513b",
				"width": 900,
				"height": 460,
			},
			{
				"segments": ["AmazingFeature", "image", "filter.png"],
				"size": 247943,
				"sha256":
					"bf07eb3e12b8b1bf96b1708aef8bc959b66a47233c8e8e8bc4895324a5f37b91",
				"width": 512,
				"height": 512,
			},
			{
				"segments": ["AmazingFeature", "image", "blur_line.png"],
				"size": 29998,
				"sha256":
					"440ee1c4034a042d0236aa1d5fabd3559d531e0734757d72beb62a0a7395ec66",
				"width": 900,
				"height": 249,
				"straightAlpha": true,
			},
		],
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"4e7c79645f32be85c22d46cb17603d06",
					"shaderGLES",
					"285f18a9f16ab4160ffc7d306ab1bdad.frag",
				],
				"size": 2756,
				"sha256":
					"b890829f72aef7b13a614483b853cb263c74cd3b8fd5805a8d2ea04af550fea9",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"6938d164f97c1895b9207f31a0489952",
					"shaderGLES",
					"ed5aa87c9fb2ba60a21155c0cef2be10.frag",
				],
				"size": 826,
				"sha256":
					"ee02c22e311660f4399540f895df43387d01cd81e7b4c6ef1135153fb2241893",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"546056214bc6c0e6a1c145d73ef2ea55",
					"shaderGLES",
					"f0784f31a3a0ae83dbfe318b22673571.frag",
				],
				"size": 1908,
				"sha256":
					"bb86b748163981665e0ab4ad5a105c3ce9f5fdaf678afad8b01c01607a77e103",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"f7c7273a6f62e2ce57c31f9d5a505b91",
					"shaderGLES",
					"993b0b2dbba424b4ee55c6697cee9726.frag",
				],
				"size": 920,
				"sha256":
					"d49794d6ca6cc6573b8fe9b3d63bc4bf6895dfbd835975e769b9728b48779e7f",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"927039b7656716a1e01b4d3e94a2f767",
					"shaderGLES",
					"87b9e4b4fad03c08651420391c3b1b2d.frag",
				],
				"size": 5237,
				"sha256":
					"d141ab0162beab2f1dd0d5763b6413f3a3530f0707889fdc358d883ce22e04a9",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"5481e1b3576efd936c8d9b3b14687468",
					"shaderGLES",
					"76238cc8b0508e0b1b68d2f84d423294.frag",
				],
				"size": 181,
				"sha256":
					"7ba52bfd937aaa0b0dd893f844ac21ba2bc223af880fae347f42dd0e85c39d7d",
			},
		],
		"streams": [],
		"laserStyle": "streak",
		"sceneDefaults": [0.701, 1, 0.62],
		"surfaces": [
			{
				"segments": ["AmazingFeature", "mesh", "Cylinder_2.mesh"],
				"size": 117363,
				"sha256":
					"6f26c0b17ea5f7b9544ebfb58f4bf7b068139ca2ecd4702d007de3776615619a",
			},
		],
		"dependencies": [
			{
				"segments": ["AmazingFeature", "main.scene"],
				"size": 23782,
				"sha256":
					"0c65192f30827fea379d1258d62c0ff1f519c55bce15eabee6e6f97cf1b40127",
			},
		],
	},
] as const;
