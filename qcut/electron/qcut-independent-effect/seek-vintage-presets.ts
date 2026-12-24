import { VIEWFINDER_PRESETS } from "./seek-viewfinder-presets.js";

export const SEEK_VINTAGE_PRESETS = [
	...VIEWFINDER_PRESETS,
	{
		"family": "seek",
		"kind": "tape-scan",
		"effectId": "7399495454536289570",
		"name": "录像带",
		"resourceId": "6706773534074475012",
		"packageHash": "02e1f9caa88ee724ef3132e82b10db2b",
		"category": "39264",
		"vip": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_horizontal_chromatic",
		"secondaryDefault": 0.45,
		"extraControls": [
			{
				"key": "effects_adjust_vertical_chromatic",
				"defaultValue": 0.4,
			},
		],
		"fragment": {
			"file":
				"amazingfeature/Library/ShaderData/9c4d8d4e0a6a86eefda2680bb3afa91a/shaderGLES/9a06a5cb08f26131f08c44baa735c4cc.frag",
			"size": 2065,
			"sha256":
				"08f2e6afe5b3058e8ac91cbafee3707a33993e20ddd2d0658ad483f20605bb75",
		},
		"stages": [
			{
				"file":
					"amazingfeature/Library/ShaderData/c34efa049a93e8db91954dea52dc0b47/shaderGLES/6954d97147cfa22e065e7abb6f470836.frag",
				"size": 1148,
				"sha256":
					"9c6cce9242e9ce5d4042f8c7fa526b1ade805cf5bd59c2289052108206b4cc57",
			},
			{
				"file":
					"amazingfeature/Library/ShaderData/8a0102c43946075298b590bc34739a6b/shaderGLES/8c5766368458d2d38299170639df4292.frag",
				"size": 911,
				"sha256":
					"615bfc2bbb10698602df9e022814c36ff28ef0d30bf77f994be40e0b3d65b54c",
			},
			{
				"file":
					"amazingfeature/Library/ShaderData/a0c3d6f0281d9017912c661eb0e712fe/shaderGLES/99ef505a92538948f83ad325a60417c6.frag",
				"size": 553,
				"sha256":
					"790fddc5d8e29a25904edb41204d40092ea11422e89f2c5b2523a9a01f2079a9",
			},
			{
				"file":
					"amazingfeature/Library/ShaderData/857fe8c982cc50c65a36fe56d2a409ed/shaderGLES/f985df8dd5cc0a700040ee3273e98da6.frag",
				"size": 243,
				"sha256":
					"1daa75c007305b9dd9142067d6d97db6c694d69367b6c8d672c96778eb64ba26",
			},
		],
		"textures": [
			{
				"name": "leftdown.png",
				"file": "amazingfeature/image/leftdown.png",
				"size": 26185,
				"sha256":
					"55831e819d35b0ad7fb94204cd98984a9ff4ac54a144b5cb40e20f844191b8b5",
				"width": 621,
				"height": 448,
				"highByte": true,
			},
			{
				"name": "rightup.png",
				"file": "amazingfeature/image/rightup.png",
				"size": 24434,
				"sha256":
					"5444e3efb92a31f1c7c85ba92c762f1cba704f0e841158bb0d7e550bd5d27de5",
				"width": 621,
				"height": 448,
				"highByte": true,
			},
		],
		"streams": [
			{
				"fps": 30,
				"strips": [
					{
						"directory": "amazingfeature/image",
						"prefix": "lu0",
						"frames": 36,
						"width": 621,
						"height": 448,
						"size": 881852,
						"sha256":
							"6524b3e094ffd598672daea2e055c272de83057d161925478e9b069797dc0d6a",
					},
				],
				"rgbaAlpha": true,
			},
			{
				"fps": 30,
				"strips": [
					{
						"directory": "amazingfeature/image",
						"prefix": "snow",
						"frames": 18,
						"width": 512,
						"height": 512,
						"size": 2079082,
						"sha256":
							"c307b8b17082f0ee61c86a2ed14ec74ba52b522b7e33e3ca8b274132a3042a7b",
					},
				],
				"paletteAlpha": true,
			},
		],
	},
	{
		"family": "seek",
		"kind": "retro-blue",
		"effectId": "7399495469702843648",
		"name": "复古蓝调",
		"resourceId": "7078935944459457061",
		"packageHash": "92de02712bf034f49032ded83155617d",
		"category": "39264",
		"vip": false,
		"slider": "effects_adjust_sharpen",
		"defaultValue": 0.63,
		"secondarySlider": "effects_adjust_blur",
		"secondaryDefault": 0.35,
		"extraControls": [
			{
				"key": "effects_adjust_luminance",
				"defaultValue": 0.63,
			},
			{
				"key": "effects_adjust_filter",
				"defaultValue": 1,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/fd1acf1a3b1a80324624d6d22c0a3a59/shaderGLES/c1b3aebbf408306c848d3e95bc651569.frag",
			"size": 851,
			"sha256":
				"51986a8e3f7c6efb59a82fc558f3cff8ef5dad65a7264eb9a6e81f700d27cbd2",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/ac830a6cf2caef5c1f6cb509837725a9/shaderGLES/4204a41c03b91d2947975e07f8c49306.frag",
				"size": 659,
				"sha256":
					"2fb151225f5f73feeb8ec58c422a724bc7dc67d373d7a45af96cc0ebfeacd59a",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/523d32fdb1474e2ed4f2d31cd4e65add/shaderGLES/fe019533856450d6ab21149411982ad0.frag",
				"size": 293,
				"sha256":
					"aa31681576c4cc40b2948d0b8febf29f8ef5cc0e9c6f978c431cdf59a4b13a47",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/64f12b3fccd81d980eb407d5c8eb28a4/shaderGLES/8d47838f8fc0e61de0d4e4ad39448d2b.frag",
				"size": 553,
				"sha256":
					"30212b3542cf48fef1c88aa4c72f6044d0d6a007c74d2b894ecf8b4920a09a9e",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/bc1471721bee9690d14b704ed148fa62/shaderGLES/ea313e92a25a905c8b0985734fd0abdc.frag",
				"size": 690,
				"sha256":
					"d96b1e3424475fb1eeb5a9ff3d6967dc1404f87f576074550f4ca1aa79e766fb",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/75a46c4f81ae3d3a1070e0981b0c2cff/shaderGLES/592c72e7f23b22f656a6f38180666475.frag",
				"size": 832,
				"sha256":
					"bb30ccc98fd71105473a5f8ddf80804ddac46dca8185b5e17fd60fb82ccd5cb5",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/15295803a23e1a27cce03334f770c78e/shaderGLES/ba875a801b5e781afd11fa7537d5655d.frag",
				"size": 326,
				"sha256":
					"bccdadb9d4423424db8116a492f976f46d712d910e2cec63b3b0d0cd4a33bf71",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/fd1acf1a3b1a80324624d6d22c0a3a59/shaderGLES/c1b3aebbf408306c848d3e95bc651569.vert",
				"size": 596,
				"sha256":
					"c86f9d2e9e6e51d4f3745efa225f610ef4dc0142b85783a7b3e44c0444272e8a",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/64f12b3fccd81d980eb407d5c8eb28a4/shaderGLES/8d47838f8fc0e61de0d4e4ad39448d2b.vert",
				"size": 567,
				"sha256":
					"11fd61e665a1fcaa617b3ad38de11e9cbea3bdffd4fbf7ecfd2bf81fbc083c53",
			},
		],
		"textures": [
			{
				"name": "filter.png",
				"file": "AmazingFeature/image/filter.png",
				"size": 285717,
				"sha256":
					"38271b9885d737c9b9a07aa36e0ee4fb384b590cd367e9649006d168b5105d17",
				"width": 512,
				"height": 512,
			},
		],
		"streams": [
			{
				"fps": 19.8,
				"strips": [
					{
						"directory": "AmazingFeature/seq/light",
						"prefix": "light_",
						"frames": 10,
						"width": 500,
						"height": 281,
						"size": 756131,
						"sha256":
							"d2dc68709f73226fd567feed083437866e841c2448f679481eeec095737b7e74",
						"digits": 2,
					},
				],
				"rgbaAlpha": true,
			},
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/seq/border",
						"prefix": "border_",
						"frames": 10,
						"width": 500,
						"height": 258,
						"size": 69012,
						"sha256":
							"b0f5a7a628819394add58faee424bf284b69f1862b1c5e9fcd468731c6f6f2c0",
						"digits": 2,
					},
				],
				"rgbaAlpha": true,
			},
		],
	},
	{
		"family": "seek",
		"kind": "heart-bokeh",
		"effectId": "7395458141133081890",
		"name": "爱心光斑",
		"resourceId": "6709706178340852236",
		"packageHash": "699d68c610e8e090fbb227980e5305b8",
		"category": "21924",
		"vip": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_background_animation",
		"secondaryDefault": 1,
		"fragment": {
			"file":
				"amazingfeature/Library/ShaderData/63a9b3b93c5ee301cdd7168fa7f6a9fc/shaderGLES/5f3e0bb6d2d79068262fea6b610b3469.frag",
			"size": 12773,
			"sha256":
				"ead1b56570de43ef0f0f351bf7586c60791aab1448e3ea26377a8726a8649c0f",
		},
		"stages": [
			{
				"file":
					"amazingfeature/Library/ShaderData/3b242e0ebf7d37ceb8617fd4a42e1ffb/shaderGLES/1fe569c56058005a8752a195f7ec704b.frag",
				"size": 12773,
				"sha256":
					"52cc6b8fff59092ead08a1385b7625898559517ffe6ee89024eff2c972378557",
			},
			{
				"file":
					"amazingfeature/Library/ShaderData/26f16563ec90ea07fc8038ab4a2b434a/shaderGLES/592693fd91de49143f947c09115c5c26.frag",
				"size": 13972,
				"sha256":
					"f8928dd2c14b6fbe44d424a9ba076fc823285f68e9ef4269f0b5ba8b4e8e2ff7",
			},
			{
				"file":
					"amazingfeature/Library/ShaderData/85ec52c0ea5cb5961a127e4638fb2123/shaderGLES/7a532dfb264db22deee60bf2c50907a4.frag",
				"size": 243,
				"sha256":
					"1daa75c007305b9dd9142067d6d97db6c694d69367b6c8d672c96778eb64ba26",
			},
		],
		"textures": [
			{
				"name": "clipname5_000.png",
				"file": "amazingfeature/image/pass0/clipname5_000.png",
				"size": 22768,
				"sha256":
					"d857c33db5de183855ccc9983daaab070f70310eee5a81e817aadc1296f700d9",
				"width": 540,
				"height": 960,
			},
		],
		"streams": [
			{
				"fps": 15,
				"strips": [
					{
						"directory": "amazingfeature/image/pass1",
						"prefix": "a_",
						"frames": 21,
						"width": 540,
						"height": 960,
						"size": 358678,
						"sha256":
							"560edb2ff2bf30b053b0d484c31a02769dd6625d9f98364509290bfcf1a805b4",
					},
				],
				"paletteAlpha": true,
			},
			{
				"fps": 15,
				"strips": [
					{
						"directory": "amazingfeature/image/pass2",
						"prefix": "a_",
						"frames": 21,
						"width": 540,
						"height": 648,
						"size": 231239,
						"sha256":
							"1dd16dbbbfe08a5c9c99029670692aa1ec6b3e4e79db2296f1babcf1ca96e8de",
					},
				],
				"paletteAlpha": true,
			},
			{
				"fps": 15,
				"strips": [
					{
						"directory": "amazingfeature/image/pass3",
						"prefix": "a_",
						"frames": 21,
						"width": 540,
						"height": 960,
						"size": 568310,
						"sha256":
							"a329c5c70dd6e3f4960c8249585de9a7fbec2f02a6f136b278325e62055c8978",
					},
				],
				"paletteAlpha": true,
				"indexed": true,
				"pingPongFrom": 0,
			},
			{
				"fps": 15,
				"strips": [
					{
						"directory": "amazingfeature/image/pass4",
						"prefix": "a_",
						"frames": 25,
						"width": 540,
						"height": 960,
						"size": 359044,
						"sha256":
							"7c2fd3b7751c180c10fe629d189ee15cfe20c6eb08e99d8444838474fc05e649",
					},
				],
				"paletteAlpha": true,
			},
		],
	},
] as const;

export type VintageKind = (typeof SEEK_VINTAGE_PRESETS)[number]["kind"];
