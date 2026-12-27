function fragmentAsset({
	root = "AmazingFeature",
	folder,
	file,
	size,
	sha256,
}: {
	root?: string;
	folder: string;
	file: string;
	size: number;
	sha256: string;
}) {
	return {
		segments: [root, "Library", "ShaderData", folder, "shaderGLES", file],
		size,
		sha256,
	};
}

export const FACE_CAMERA_PROFILES = [
	{
		"family": "face-prop",
		"kind": "face-mask",
		"effectId": "7399494439904791808",
		"name": "侧移模糊",
		"resourceId": "7291553469180154423",
		"packageHash": "bb7b70bda546e338016ec9330ab712da",
		"category": "7728",
		"vip": true,
		"slider": "effects_adjust_luminance",
		"defaultValue": 0.4,
		"secondarySlider": "effects_adjust_speed",
		"secondaryDefault": 1,
		"extraControls": [
			{ "key": "effects_adjust_blur", "defaultValue": 0.3 },
			{ "key": "effects_adjust_filter", "defaultValue": 1 },
		],
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"layout": "pan-camera",
		"mesh": {
			"segments": ["AmazingFeature", "mesh", "mask_faceuv22994_mesh.mesh"],
			"size": 45481,
			"sha256":
				"b72c871efceab96460629a03294304b1c82bd730176835cde6c32b4d6f5fcc7d",
		},
		"scripts": [
			{
				"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
				"size": 95099,
				"sha256":
					"dbf618428a3fb4025c6016b8dda8355a92e54df87ce0d3e3e559dadb68eeef70",
			},
			{
				"segments": ["AmazingFeature", "lua", "src", "AE.lua"],
				"size": 67447,
				"sha256":
					"4c3bdca4181d155d65504d1f270ea0642986e78581a6d5c87d0298156b7c34a1",
			},
		],
		"images": [
			{
				"segments": ["AmazingFeature", "image", "mask.png"],
				"size": 15797,
				"sha256":
					"47fd164d6de636ad44092e938e3c0d9c87374d479413d15e6ed5606967f556dd",
				"width": 500,
				"height": 500,
			},
			{
				"segments": ["AmazingFeature", "image", "filter2.png"],
				"size": 236052,
				"sha256":
					"c025f2664eabf1da77e34ef89eec500f98189cc150eb63e6416367a7577206a2",
				"width": 512,
				"height": 512,
			},
		],
		"streams": [],
		shaders: [
			fragmentAsset({
				"folder": "25fcee0011e1c9471aafae7e860b3184",
				"file": "4a33df3439487d02e626a2fba1ac0617.frag",
				"size": 668,
				"sha256":
					"e1b1a189268fc1d03b636e3b80cb87cd8c5ca7792687e58ec83c1b368cfd0d5f",
			}),
			fragmentAsset({
				"folder": "f69854417ebafb8f5838aa408e92cb26",
				"file": "dd778c082ff12f6c1624477dd3e6dc67.frag",
				"size": 1138,
				"sha256":
					"93fd1ecdf00daa5a9d71ba3d2c239656cd9fbfceb2661b11d0d4fa2bb513b9eb",
			}),
			fragmentAsset({
				"folder": "26de0aa32a3753667607d07e5d22ed16",
				"file": "ff8cabc841a7358410538082966219ff.frag",
				"size": 2546,
				"sha256":
					"171f7e47350405a7960607f2d449078b76b632400603c4e56a51ee7f15e6bc1b",
			}),
			fragmentAsset({
				"folder": "5c6d958d4fb922c44d0736f667cc00f1",
				"file": "bd4cd79f232baa022bed7283d06a5943.frag",
				"size": 2525,
				"sha256":
					"dab98f204f41ee5d58268e54d5452636844ac552c967b5761b6b757e83f324ce",
			}),
			fragmentAsset({
				"folder": "ddb9cf649bf63d1d3fd65b801a764e53",
				"file": "3be25c4d2276c0af828fad7e845fdf38.frag",
				"size": 2470,
				"sha256":
					"d3147382b69fcdcbe02b165b2e42988a37bc2793df82cfd26e1c015b1fb64cc8",
			}),
			fragmentAsset({
				"folder": "3eb87d95534b5b4dfe0da0108b3f0d2b",
				"file": "7fe121b555ec7a5ff09c346404ff2103.frag",
				"size": 2449,
				"sha256":
					"897e98b5d4709400a8fcdbc9178947d961fb57b3de69913d6b9f55fc33134fa3",
			}),
			fragmentAsset({
				"folder": "1186e028693f4a4edb5889b24aad0633",
				"file": "1faceef6c1a71806b032e3d5a3259397.frag",
				"size": 3226,
				"sha256":
					"14e6eccd8b71b3a31d1e479d4d4e41521ac92ad661b7135417f44aa43825676c",
			}),
			fragmentAsset({
				"folder": "7e55967764f116e6ef643942c83e05cb",
				"file": "b07661eab714d68fedc7858c8d163e3f.frag",
				"size": 882,
				"sha256":
					"f1741020a9a988ee0836391c36080b1cb74e5ddc03cd059ef50694d0f24e9b87",
			}),
			fragmentAsset({
				"folder": "94e0c5c4cf2285f21ee0b8a31a9745b0",
				"file": "22b10cd58a8ff2f5108f1df608ad00f7.frag",
				"size": 300,
				"sha256":
					"0e671724758fb5de73b3d8e073412895b46330a83200da95f53ebf3251679b0d",
			}),
			fragmentAsset({
				"folder": "1336614ddf48313091331406d15a06e4",
				"file": "32944ec67eba43b1e1d3dabe760db19c.frag",
				"size": 444,
				"sha256":
					"ea9cc35c75fa48218deb1ed664e1e402fce95c5e03a36e4a33dca88a01a21126",
			}),
			fragmentAsset({
				"folder": "f5a4447c9b31e86523433951784e7166",
				"file": "6b69b8cc69a2aeed5f198c7c99f6f939.frag",
				"size": 838,
				"sha256":
					"cf21e5eefee28db0629ec588295101dbeeafef2297260ced8c5f4672c014e9bf",
			}),
			{
				"segments": ["AmazingFeature", "xshader", "Video.frag"],
				"size": 302,
				"sha256":
					"de28cb691047e265877056fbce07a4e5125c0d8b47ecab8d9ed38b9e765cf8a5",
			},
		],
	},
	{
		"family": "face-prop",
		"kind": "face-mask",
		"effectId": "7399496007739788559",
		"name": "曝光变焦",
		"resourceId": "7259639809491079737",
		"packageHash": "3374ba867b8a26a05e81311ada3171d9",
		"category": "7728",
		"vip": true,
		"slider": "effects_adjust_blur",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_soft",
		"secondaryDefault": 0.7,
		"extraControls": [
			{ "key": "effects_adjust_luminance", "defaultValue": 0.7 },
			{ "key": "effects_adjust_speed", "defaultValue": 0.3333333333 },
		],
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"layout": "zoom-exposure",
		"mesh": {
			"segments": ["AmazingFeature_blur", "mesh", "mask_faceuv22994_mesh.mesh"],
			"size": 45481,
			"sha256":
				"d9b5c96e0325e0af31ba00edf16082c16f667984154d6331edffd36fc48a2bd0",
		},
		"scripts": [
			{
				"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
				"size": 20223,
				"sha256":
					"7a8076e0332706dd915df26d56fe5be2dc1c52eb0d8dc7f684494fc6375fc1ac",
			},
			{
				"segments": ["AmazingFeature_blur", "lua", "SeekModeScript.lua"],
				"size": 20739,
				"sha256":
					"dcb7f050c2a923e936fd926bb82f0364f6846aad0022f420eaaf4284e5bf6377",
			},
		],
		"images": [
			{
				"segments": ["AmazingFeature_blur", "images", "face_mask.jpeg"],
				"size": 26691,
				"sha256":
					"039190fadcc64c67e43eaa6620ec1d06d1af3a0bd4b98f6094539e8429391c9c",
				"width": 500,
				"height": 500,
			},
			{
				"segments": ["AmazingFeature", "image", "filter2.png"],
				"size": 243400,
				"sha256":
					"d69c307ab663633ebe441ef22bfadd2ca5152e4ec70b3545862fcd79ec499206",
				"width": 512,
				"height": 512,
			},
		],
		"streams": [],
		shaders: [
			fragmentAsset({
				"folder": "028f78b6b6652093a2beab2e11ad3a59",
				"file": "a02dc6e8f6d4af272101241357215d69.frag",
				"size": 1065,
				"sha256":
					"50bd90a7846d689bad33e68f5d51fb39bdcee5c997c12808f227739c50545c41",
			}),
			fragmentAsset({
				"folder": "f008fe03702243acda50bcf2772b9027",
				"file": "3417b3d5398b6b2950f2479ec0b8ed06.frag",
				"size": 2951,
				"sha256":
					"c9bfa24d53359530a2ed297cee2cfced63932bb4714c6edf9e19df783896d6f5",
			}),
			fragmentAsset({
				"folder": "d9d90071b353b36491eefa915a692462",
				"file": "b26fd5c7d055cdf397db7f104a521b69.frag",
				"size": 982,
				"sha256":
					"077aba731fb4d1d23f73b2340206211e228bad0c59b528d8553c97467ca06630",
			}),
			fragmentAsset({
				"folder": "14cf268d0e7887f14b22022773dddff8",
				"file": "690fd675cdca76cab5af1166b8f6f656.frag",
				"size": 1470,
				"sha256":
					"1dd6b2951b4335e413cc17d02bad50e0d6367067ca46fca1a94fb0b974d8a85a",
			}),
			fragmentAsset({
				"folder": "352a8d907182a3b65c9d71698ccf5d54",
				"file": "feedb0cd43405deca164d9fefe2ddb9a.frag",
				"size": 1468,
				"sha256":
					"fcaf7950b1ef85a2c4b513fce01c1f2efc27e3da5a92ecdef784d92bb85bc876",
			}),
			fragmentAsset({
				"folder": "cd79a257c9b80e5a23449c901b90e6b9",
				"file": "57eb8e3f928036d3fecbb3e06cf00f3a.frag",
				"size": 1538,
				"sha256":
					"b94ad067e2d45b60a04bef012b7909290e4d339cda7b0adb9326f309ca8e8e96",
			}),
			fragmentAsset({
				"folder": "490d3d716b51959c83d96990e9a67de3",
				"file": "050cae4c0237aaa29b66097dc56420e9.frag",
				"size": 1467,
				"sha256":
					"9f0234daa86e78e860d3fb7599ada1f69fa3ab1dec0dedb835e465cacffa3198",
			}),
			fragmentAsset({
				"folder": "7e272b56362d1214ed0c1fc489876994",
				"file": "42a84a770cfc980e6dc73cbaf13a5c5a.frag",
				"size": 1468,
				"sha256":
					"2de404fe04de5d10d3bce3da9738f420100404f406e5452788500ce9698ae0b2",
			}),
			fragmentAsset({
				"folder": "a3e15ae59c8b9aecd78cd39876f71204",
				"file": "03a89a0278caaf68db8d04fa87289f3c.frag",
				"size": 865,
				"sha256":
					"39960b65c690bf681a4c0fcd0a82f60c6ea85c8ec4c00e40c56ba824596bbc6c",
			}),
			fragmentAsset({
				"folder": "dae1c456d72dd40ff5e142ed6095d2ec",
				"file": "a89c6bf04b278e639e372428e97afb21.frag",
				"size": 2167,
				"sha256":
					"cbec459a5990dce23211621cf929d78c8ebcb96e651e2cd6267ca5cb61cabb33",
				"root": "AmazingFeature_blur",
			}),
		],
	},
	{
		"family": "face-prop",
		"kind": "face-mask",
		"effectId": "7399495058015259938",
		"name": "弹性闪动",
		"resourceId": "7161280260435087885",
		"packageHash": "9c5da5166d8cbc339169db5fdb3aea5b",
		"category": "5913750",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_distortion",
		"secondaryDefault": 0.3,
		"extraControls": [
			{ "key": "effects_adjust_luminance", "defaultValue": 0.6 },
			{ "key": "effects_adjust_range", "defaultValue": 0.45 },
			{ "key": "effects_adjust_intensity", "defaultValue": 1 },
			{ "key": "effects_adjust_blur", "defaultValue": 1 },
		],
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"layout": "elastic-flash",
		"mesh": {
			"segments": ["AmazingFeature", "mesh", "mask_faceuv22994_mesh.mesh"],
			"size": 45481,
			"sha256":
				"af4852ebf62550e9bbcce2c9d764598edf849f8f3879e4c40d683a95a01a2f37",
		},
		"scripts": [
			{
				"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
				"size": 77268,
				"sha256":
					"6fa9ddc797111d5baf9392939728bb2c513a282be8b93369baed2735d8172fe7",
			},
		],
		"images": [
			{
				"segments": ["AmazingFeature", "image", "face_mask.jpeg"],
				"size": 50316,
				"sha256":
					"2b6a2d12bf96c932bd2aadbd0a0b48d97870f7653d47835c77d53298fccd6dbd",
				"width": 500,
				"height": 500,
			},
		],
		"streams": [],
		shaders: [
			fragmentAsset({
				"folder": "88fe2ebeae02907b4ff492fb4d9d9600",
				"file": "1b757f381313f4808b8e27c35df9eaf5.frag",
				"size": 1065,
				"sha256":
					"50bd90a7846d689bad33e68f5d51fb39bdcee5c997c12808f227739c50545c41",
			}),
			fragmentAsset({
				"folder": "7379eb41682fd9e72eba20a4f4c94aed",
				"file": "047df7812e0c03c4ff9836bd42d8a8dd.frag",
				"size": 299,
				"sha256":
					"3fce990b746e8024bc687f5f7e23c5d1355db8319c19a3794eccdb34f5f2b798",
			}),
			fragmentAsset({
				"folder": "4f5d247ca7f35fac400535ca43084a78",
				"file": "b4f8f76f075fe7ae246e9db6db531e56.frag",
				"size": 790,
				"sha256":
					"28935c93221ba20d314e8415bebcaaeda0f568fb46c7576be3a8bb6bc8c34e1d",
			}),
			fragmentAsset({
				"folder": "0e2aa0e5b382d4d4d7a0fd2789b66d6c",
				"file": "e406f3e1e2b576f01154ed5721b7b325.frag",
				"size": 12817,
				"sha256":
					"27085e1c569eece57fc388ee451331d4563f7b3758a17c633a6423e81f35d144",
			}),
			fragmentAsset({
				"folder": "dd7cc80ea0d8cfca413bee73025823ae",
				"file": "597042e307dc757a7bda9bf7c66c9947.frag",
				"size": 320,
				"sha256":
					"3c81e5e6a483232289cb75f121532e80b8769db91caec5c6c67b3dffd26d693b",
			}),
			fragmentAsset({
				"folder": "599b2380dcfc2766b5fc509174af05b9",
				"file": "646cfca6d51b07ce2a7321e9aaea7050.frag",
				"size": 1223,
				"sha256":
					"3b44e25a8e41e90f9759beac733baf4ef9b01b39f671b947c8bb90b5ae32004f",
			}),
			fragmentAsset({
				"folder": "0920119c19cf3fa15dc246d849f6e2fb",
				"file": "7495fe924b38451cd71295dabad8548f.frag",
				"size": 1231,
				"sha256":
					"7921c4221dc9d9065f1739c7b012a373b0deaac469cf1679588e563505365918",
			}),
			fragmentAsset({
				"folder": "365e42fbc8e39f1d47860873aa38a0ef",
				"file": "95a60c33abc43a965410c5ba300652ff.frag",
				"size": 1448,
				"sha256":
					"a2fe8961f8b68ad931d03af3c2d6dbcec2bdbb695b35a5f0b5dcea4932ee1abe",
			}),
			fragmentAsset({
				"folder": "0d0f497cbdf3eb891aca01cba5fc3aac",
				"file": "c00e809b1667b17655a85103e5b049d1.frag",
				"size": 3587,
				"sha256":
					"01c6fe6758e6e2256d96ad5f07a4e041aeb06620abaebd1f31e0e21cf84d8e62",
			}),
			fragmentAsset({
				"folder": "73a8253d822210ff8b4dc43564ca8c49",
				"file": "16b32f9782c6ddd71bdf0b23c74a74c5.frag",
				"size": 590,
				"sha256":
					"1b2075d8bd7a29869bd2ade71363f0827437094fa4589cb6b99fc8a1005a3397",
			}),
		],
	},
] as const;
