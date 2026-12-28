import type { MaskProfile } from "./face-mask.js";
export const DIAMOND_BOKEH: MaskProfile = {
	"family": "face-prop",
	"kind": "face-mask",
	"effectId": "7399495420214398260",
	"name": "菱形光斑",
	"resourceId": "7316813562783994395",
	"packageHash": "daf5c8c051daba6332ea6911ec834af4",
	"category": "7728",
	"vip": true,
	"defaultDurationMs": 3000,
	"requiresMatte": true,
	"slider": "effects_adjust_filter",
	"defaultValue": 0.55,
	"secondarySlider": "effects_adjust_range",
	"secondaryDefault": 0.25,
	"extraControls": [
		{
			"key": "effects_adjust_color",
			"defaultValue": 0.23,
		},
		{
			"key": "effects_adjust_blur",
			"defaultValue": 0.65,
		},
		{
			"key": "effects_adjust_speed",
			"defaultValue": 0.45,
		},
		{
			"key": "effects_adjust_vertical_shift",
			"defaultValue": 0.75,
		},
	],
	"layout": "diamond-bokeh",
	"mesh": {
		"segments": ["AmazingFeature", "mesh", "mask_faceuv22994_mesh.mesh"],
		"size": 45481,
		"sha256":
			"93fcf7c1afe77606a37ec98861c7db1efd608039528fe3d9c01c43c51dfd1635",
	},
	"scripts": [
		{
			"segments": ["AmazingFeature", "lua", "ImageBusinessSlider.lua"],
			"size": 2680,
			"sha256":
				"8c758df90d84fe42c09e19923f96f3ab666bda5f87a8bc29996b30a30cbad3a7",
		},
		{
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 7732,
			"sha256":
				"ecd4f09da577e52c60baf0ca4b94304243ca1109e6301f28a362b0baa4f7fc7f",
		},
		{
			"segments": ["zoom", "lua", "ImageBusinessSlider.lua"],
			"size": 3582,
			"sha256":
				"836eb0a4c89c6690615a45ca9c2f12e8b0100ffd55b62becd52b341c524b892e",
		},
		{
			"segments": ["zoom", "lua", "SeekModeScript.lua"],
			"size": 5372,
			"sha256":
				"cbeb313c281386915a2fa8e0198ae5489e2b83efc89492a4dc24d09e785d53f1",
		},
	],
	"shaders": [
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"b8fc766d6770e0a42bea7025e52ae1c8",
				"shaderGLES",
				"b75bb3f887697a5e563337368bd72db5.frag",
			],
			"size": 1069,
			"sha256":
				"13ced85568a3fbdd1cb3bb0ddb1f0cc2978ea0e25d76f35317fb89971d8e1cd7",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"0763f876fa993da90935dcc582b3af71",
				"shaderGLES",
				"83f56fd8cb65fcabf93cbb19f00deea9.frag",
			],
			"size": 1578,
			"sha256":
				"58771d658a449d641f50e7e7ee2ecb5168403ea75ba7c83bb14d267d550a9f96",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"089204feb84702f705433c2eb7e106f5",
				"shaderGLES",
				"b81c0eb0fb7251b04fb6ab1a8fb71fc1.frag",
			],
			"size": 9730,
			"sha256":
				"2a0dc5634e4edc72eb21e1d2e2e1677b3430005b960a359d649896105e1176c9",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"00ab614e5f22ac50a7341f58a98ba7c3",
				"shaderGLES",
				"5172d991f4edd38c92a21f8470f018bb.frag",
			],
			"size": 3267,
			"sha256":
				"0c41666ea64155d7c1bf58b26da48705dcdf32604b21935ecd027c3bf59f301c",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"97b56d0d836f5242f79923b0a7f0d9c2",
				"shaderGLES",
				"53a7f8bc02154e025939d0ab1aaa9212.frag",
			],
			"size": 5460,
			"sha256":
				"d5e09a6cd018f04c71a083ede2665755f41184d0c49292b7b82f2ef75bc494f3",
		},
		{
			"segments": [
				"zoom",
				"Library",
				"ShaderData",
				"29adb33387c9b35e0644efc4ce9112d8",
				"shaderGLES",
				"acbb6a916624ac2a85b46b651f3786e1.frag",
			],
			"size": 2209,
			"sha256":
				"737ec68a61ae136bb3abba923d20604b34e6de2c37f31258c2dcd10e7bf6eb51",
		},
		{
			"segments": [
				"zoom",
				"Library",
				"ShaderData",
				"0f165d33d254d89f55318dafe3be9b2c",
				"shaderGLES",
				"6c373dc4e19080d79b18aeedb49dd19b.frag",
			],
			"size": 3989,
			"sha256":
				"b6ce849df80ae6abe73ca0d8febdeca448b55a63079b7fb462edc4d79af98afe",
		},
		{
			"segments": [
				"zoom",
				"Library",
				"ShaderData",
				"34edaec81bb5a0ee620e11b149b7a4ce",
				"shaderGLES",
				"b1e121ce7b4b21950186bb7ae7a7fe83.frag",
			],
			"size": 4871,
			"sha256":
				"990f6978c858d4471cc068ef83ec1f76165aed951ffae1bfa38715c6dbbc81c6",
		},
		{
			"segments": [
				"zoom",
				"Library",
				"ShaderData",
				"146cb882e4db8b37ef1ba82db2b2f1c5",
				"shaderGLES",
				"79f8f7517cc45c014fc43660c8b0a15b.frag",
			],
			"size": 4924,
			"sha256":
				"935579a65e80ded60445da71a61391bdc878c56fb26e72e372dcadbaf91a50de",
		},
		{
			"segments": [
				"zoom",
				"Library",
				"ShaderData",
				"9779360ad9dc2898c58d8f1615c6b49f",
				"shaderGLES",
				"66be629d2a4100bb9e8e25252fa59691.frag",
			],
			"size": 4869,
			"sha256":
				"e3da273db650c059dc46169a996733432e7051be3f94f32885127a1a759c6c4f",
		},
		{
			"segments": [
				"zoom",
				"Library",
				"ShaderData",
				"cd086a5f99eb6a24abf772f3f44eb31a",
				"shaderGLES",
				"d93a01abfafc79effc7abc3f676b6304.frag",
			],
			"size": 4970,
			"sha256":
				"ba97580c85eaaf136522f7aa014f605840d8e48e3df382699464335b5c3f1322",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"97b56d0d836f5242f79923b0a7f0d9c2",
				"shaderGLES",
				"53a7f8bc02154e025939d0ab1aaa9212.vert",
			],
			"size": 601,
			"sha256":
				"c85b68dc6ef960537f65acf95e0310629d388dc0841cc9f921fe42ff94513fae",
		},
	],
	"images": [
		{
			"segments": ["AmazingFeature", "image", "20231211-145539.png"],
			"size": 159832,
			"sha256":
				"25cc3f6f4aba1cdb9954d25e0862675f291ed382e7a81df6ec098363388d0ecd",
			"width": 954,
			"height": 954,
		},
		{
			"segments": ["AmazingFeature", "image", "filter.png"],
			"size": 252746,
			"sha256":
				"addb48185c01c99fa65fe99f2f3afbe5f662f9bb3463bbaead0838feefafc268",
			"width": 512,
			"height": 512,
		},
		{
			"segments": ["AmazingFeature", "image", "col2.png"],
			"size": 375,
			"sha256":
				"1e4389d4f5153160836203f108e3c2d175f2683db1edc68014ecb541c4fc7ff5",
			"width": 180,
			"height": 1,
		},
		{
			"segments": ["AmazingFeature", "image", "filter 2.png"],
			"size": 299220,
			"sha256":
				"5d01bf580824527b66f734f670a48e4bab9f1bf8c84f85b954681364bbe38302",
			"width": 512,
			"height": 512,
		},
		{
			"segments": ["AmazingFeature", "image", "warmColor.png"],
			"size": 267642,
			"sha256":
				"95ec73f9c5976410854d44f2ccfe5692ac8092fada108109f69336e4c374a283",
			"width": 564,
			"height": 564,
		},
		{
			"segments": ["AmazingFeature", "image", "random_pos.png"],
			"size": 303652,
			"sha256":
				"f484fc3d658f5a76c62d53f4a19bcd62b178b1cf27d7648488c3d1cb94d36e24",
			"width": 550,
			"height": 550,
		},
		{
			"segments": ["zoom", "image", "filter.png"],
			"size": 314362,
			"sha256":
				"9cfff1f594aebc0fc60ef37e914b904747b1ccab85de4a9ac594763631432171",
			"width": 512,
			"height": 512,
		},
		{
			"segments": ["zoom", "image", "noise.png"],
			"size": 203143,
			"sha256":
				"1c543fee123854dc58ff42d70c62b0e62b382882fcee07780945ddaec38a6b0a",
			"width": 1024,
			"height": 1024,
		},
		{
			"segments": ["zoom", "image", "lingxing.png"],
			"size": 35860,
			"sha256":
				"9fc4f9fdb9874a72c3b4cfc077290e18e984b1b4f676afc1fc47bfba009de607",
			"width": 400,
			"height": 400,
		},
	],
	"streams": [],
	"clip": {
		"file": "AmazingFeature/video/1.mp4",
		"size": 353831,
		"sha256":
			"4c277885704a74914c2560c52ad126e3e5a60680d753ed3c55b877ec0630cbc3",
		"width": 1920,
		"height": 1080,
		"fps": 30,
		"frames": 167,
		"packed": true,
	},
};
