export const PORTRAIT_RAINBOW = [
	{
		"family": "portrait-effect",
		"kind": "portrait-rainbow",
		"effectId": "7399497649155525923",
		"name": "彩虹流体",
		"resourceId": "7273753115604554295",
		"packageHash": "4110e961c4394fbbd3a2f43665bc1f82",
		"category": "40521",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": true,
		"slider": "effects_adjust_distortion",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.8,
		"extraControls": [
			{
				"key": "effects_adjust_luminance",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_size",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_color",
				"defaultValue": 0.9,
			},
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.33,
			},
		],
		"controller": {
			"segments": ["AmazingFeatureSmoke", "lua", "SeekModeScript.lua"],
			"size": 2955,
			"sha256":
				"c302c16cf0129803d86dfb34220bc282335689138efe47d1dc4f6fcfcdc84f77",
		},
		"images": [
			{
				"segments": ["AmazingFeatureSmoke", "image", "noise.png"],
				"size": 30269,
				"sha256":
					"56e7a2c9859b235581f2a10b00a275b28619cc752f4334ed5a688441b4dd9779",
				"width": 125,
				"height": 125,
			},
			{
				"segments": ["AmazingFeature", "image", "color.png"],
				"size": 2472,
				"sha256":
					"1058a8b05cb580485827312627a21eec9a67c7ff75b0deecac643e7b41d28168",
				"width": 141,
				"height": 5,
			},
			{
				"segments": ["AmazingFeature", "image", "filter.png"],
				"size": 236751,
				"sha256":
					"f078f2d7ea719c03f229d798a50e85b976bc34ff73528968ca9547387949cc09",
				"width": 512,
				"height": 512,
			},
			{
				"segments": ["AmazingFeature", "image", "filter1.png"],
				"size": 355462,
				"sha256":
					"f38d1afbcfc28497aa68b368971db2b16ef4210e0a3ab7e11fb5bc4b8a5a6d6b",
				"width": 512,
				"height": 512,
			},
			{
				"segments": ["AmazingFeature", "image", "filter2.png"],
				"size": 98954,
				"sha256":
					"81a4407eb575cad226ba79692dd2f2f33d56d6b14519b44fb3e04e0fe8d168bb",
				"width": 512,
				"height": 512,
			},
		],
		"script": {
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 14890,
			"sha256":
				"51105efe58f29a8e129d35bd1a910cfe054203be0e588d648a49f7245460b70b",
		},
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"c72e2d5060b52fa40bfab88253479bdd",
					"shaderGLES",
					"1fd0fd834d71cb5d3b549e52cc655d97.frag",
				],
				"size": 611,
				"sha256":
					"bac0b5b8ddda40c119c3a90474a511b185db7aa448c1f28992a132f028fa4f18",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"52adb412725ad2c71b3824c2d6e25466",
					"shaderGLES",
					"1a01d5286f63299dad1b7e3e6f26d296.frag",
				],
				"size": 267,
				"sha256":
					"45adceff346d36b6d59dbfc17d23eae857454cb5b4ec4646820339ee0590c5f2",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"aada6aa9b65fa506030aa1c045b143aa",
					"shaderGLES",
					"a4ce61d133388000014f12ea0119e168.frag",
				],
				"size": 2474,
				"sha256":
					"9c2b8b3b607603c48c00758eae8c5d763fa0979cbacd9cc5a59b23c793b17b7d",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"459c7ae4fd91ae66067c99985f637c87",
					"shaderGLES",
					"e2ba7100694ab428e244d4e87b9a1475.frag",
				],
				"size": 1199,
				"sha256":
					"f9ff364ad43bdcc753d807ba06bbfba1f6d1ffe1cce6a44710642adb924271aa",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"843628311068334c8b895ce177a9233d",
					"shaderGLES",
					"a8b142d430599538a736ed1604a864ed.frag",
				],
				"size": 421,
				"sha256":
					"53b2bb6bab4a545bcc873c0f15cea59d1e0197ca76e85119c97a1bc14a880b2c",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"8208365d10f07322d80a083f153360e5",
					"shaderGLES",
					"ed81a4d43394f86cc20b3e217c4c38f3.frag",
				],
				"size": 705,
				"sha256":
					"6f45210a2ad5484ba9db8690f89b014178945b574e83c69fc6ce6627576b74e3",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"a490449a0c5fa36df5b6ee8bcec026fb",
					"shaderGLES",
					"abddbe362b8daaee3a9d750b7eab7931.frag",
				],
				"size": 2157,
				"sha256":
					"cfba740019aa3280b6a85d44d4428d767b3a270d843be028adf03ced1a65a9ca",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"85c2b50314c859aedb83bd0ab01e8a36",
					"shaderGLES",
					"9eebc0601dc54a5252182394394996b1.frag",
				],
				"size": 2157,
				"sha256":
					"cfba740019aa3280b6a85d44d4428d767b3a270d843be028adf03ced1a65a9ca",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"5c07334d22b12b10099278ba0bcdca79",
					"shaderGLES",
					"aa50628b4208586011c7ae453ece5858.frag",
				],
				"size": 6045,
				"sha256":
					"9885229ad113fceed1576aeeabd4b9da38f27655247f7bfcb6c98a549bacb188",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"af7cd9245260060433fe515512871e41",
					"shaderGLES",
					"74784d87fa0240a91fc37d1feb398493.frag",
				],
				"size": 1311,
				"sha256":
					"99e3c70c386b9ccf8904f8f6402c750f75a64e9eb5e8e2ffee3c341920703d2c",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"07e070703db99ca282a141a2deedaaaf",
					"shaderGLES",
					"29b24ddb32214bc53c3673ca9b1af4aa.frag",
				],
				"size": 2470,
				"sha256":
					"57c0d6a09d8bd5b6d542b8553770ffad722a5b7fe23a1dea384fa31e457b72fb",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"4c9e6073a7673b96edda3b28feca96fb",
					"shaderGLES",
					"6e1334a09e2a1ef6fb83fd9a903fbeaa.frag",
				],
				"size": 2449,
				"sha256":
					"ca83241b80626d83f5f039e03a09e0dafd7e41dd7cbc1445c9258ea53fec55f8",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"89c7b826e8d5252bf8875e76acb0d8a4",
					"shaderGLES",
					"8739bcd82187232cf83eaebe28e3c341.frag",
				],
				"size": 2470,
				"sha256":
					"d3147382b69fcdcbe02b165b2e42988a37bc2793df82cfd26e1c015b1fb64cc8",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"3ce58a838e1748e14c0da9f0ed06255e",
					"shaderGLES",
					"2c6efd47449dab15db4002f85296606e.frag",
				],
				"size": 2449,
				"sha256":
					"897e98b5d4709400a8fcdbc9178947d961fb57b3de69913d6b9f55fc33134fa3",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"6291a9221acc590f10b4d3da021e2ddc",
					"shaderGLES",
					"318ffd6c5bb2c9df85871b1f80392138.frag",
				],
				"size": 4163,
				"sha256":
					"0c3f99a54ae3bf094d63b38e018406be431d25c94be3dcd89154802eae77df74",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"363acf588ed79258a7043e3b234a42c3",
					"shaderGLES",
					"e0b379b23b32277aa77bf33aafe81059.frag",
				],
				"size": 2001,
				"sha256":
					"5a519b776444fe20dab122866c37e300f2c643aa469352c582299d36181f6247",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"8bee66f8bb8b54ff241c7be154a5af8a",
					"shaderGLES",
					"80e27c8e7f3eca58959450144c52c061.frag",
				],
				"size": 2001,
				"sha256":
					"5a519b776444fe20dab122866c37e300f2c643aa469352c582299d36181f6247",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"62e0f3ef3a40b455a1f12220b1c32dac",
					"shaderGLES",
					"540d747e8f232881142e8abe9ae45da6.frag",
				],
				"size": 1347,
				"sha256":
					"ac1e69ed0be442461fb05914c02e6a6e0b87624f3718bdb9ce5430471cbb19fa",
			},
			{
				"segments": [
					"AmazingFeatureSmoke",
					"Library",
					"ShaderData",
					"0e664bf5d15a56caf4a440d7e8d001a7",
					"shaderGLES",
					"51be7b2dabc654e1a9e55a81e338e0fb.frag",
				],
				"size": 807,
				"sha256":
					"229e16068aed164d62d5cb48b3c6c3025f81fdec850dbfac953051c90d13c80f",
			},
			{
				"segments": [
					"AmazingFeatureSmoke",
					"Library",
					"ShaderData",
					"09806bfccb7025d564b2fe6da70720dd",
					"shaderGLES",
					"f26c4a5d5af0073bbe359d3234237c5e.frag",
				],
				"size": 1298,
				"sha256":
					"e7bce77c49ec5a7a193b3c6bd1477f74ad32ea83bcfd6534111ace80a093312e",
			},
			{
				"segments": [
					"AmazingFeatureSmoke",
					"Library",
					"ShaderData",
					"1354c389b4d44661106a5f800bc9fd14",
					"shaderGLES",
					"c107bc2e9a271875ddadef735239f512.frag",
				],
				"size": 623,
				"sha256":
					"53600342fc5ea8760b27dd2e3ec6bb3433da6aada2fdd65f20cfa05fbba056d2",
			},
		],
	},
] as const;
