import { LAYER_BORDER_PRESETS } from "./layer-border-presets.js";

export const LAYER_GREETING_PRESETS = [
	{
		"family": "seek",
		"kind": "hand-lens",
		"effectId": "7447417965676335667",
		"name": "放大镜视角",
		"resourceId": "7447417965676335667",
		"packageHash": "36ecd7ee150e8d380ac599ec9c576def",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_horizontal_shift",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_vertical_shift",
		"secondaryDefault": 0.5,
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiBulge/shaderLib/shaderGLES/230f3c1e5dc42612478904783b13eddb.frag",
			"size": 1595,
			"sha256":
				"00d81452bda0b8e8c9eb543a77e77fcb985cb2d279154e36b40985bf1a78b452",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiAnimSeqLoadAndCrop/xshader/shaderLib/shaderGLES/eade43c2f1bac03288c074b3071433fe.frag",
				"size": 3694,
				"sha256":
					"c6234921ff63b614de29afe2fbe8e873b1997b1fa50b88b32147246331961de7",
			},
			{
				"file":
					"AmazingFeature/effects/LumiLayer/xshader/shaderLib/shaderGLES/311011f458f3dd960d75dc31e1ae2f74.frag",
				"size": 43233,
				"sha256":
					"046d08e29661630421ed8791452b73cec9460225ce784cf1e3ff462b6b39a9a1",
			},
		],
		"textures": [],
		"streams": [
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/glass6",
						"prefix": "glass6_",
						"frames": 90,
						"width": 487,
						"height": 487,
						"size": 5489910,
						"sha256":
							"6d640ba263c2edb714987640b88f5e622489a48e266749eb74684b30a0838a4c",
						"digits": 5,
					},
				],
				"rgbaAlpha": true,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 12225,
			"sha256":
				"ad8ced99e5172c715761683a12b7242cf920173b9511242ca2f20c24746562a9",
		},
	},
	{
		"family": "seek",
		"kind": "spring-bubbles",
		"effectId": "7486669367283993918",
		"name": "春天你好",
		"resourceId": "7486669367283993918",
		"packageHash": "932be379d7ab67115dbf3ead3d3122b3",
		"category": "7729",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiAnimSeqLoadAndCrop/xshader/shaderLib/shaderGLES/eade43c2f1bac03288c074b3071433fe.frag",
			"size": 3694,
			"sha256":
				"c6234921ff63b614de29afe2fbe8e873b1997b1fa50b88b32147246331961de7",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiLayer/xshader/shaderLib/shaderGLES/311011f458f3dd960d75dc31e1ae2f74.frag",
				"size": 43233,
				"sha256":
					"046d08e29661630421ed8791452b73cec9460225ce784cf1e3ff462b6b39a9a1",
			},
		],
		"textures": [
			{
				"name": "01.png",
				"file": "AmazingFeature/resource/images/01.png",
				"size": 11398,
				"sha256":
					"d0b4ce9e649c0cb43fc63f2e450ace9d8bb8d09ac4e0bcdd42a543c17fc6ac1b",
				"width": 400,
				"height": 400,
			},
			{
				"name": "02.png",
				"file": "AmazingFeature/resource/images/02.png",
				"size": 15557,
				"sha256":
					"ed34e41a8bf27df1822644e3d9a86b1658ce3cee6839b020266eecbd0a989dd3",
				"width": 400,
				"height": 400,
			},
			{
				"name": "03.png",
				"file": "AmazingFeature/resource/images/03.png",
				"size": 9927,
				"sha256":
					"e8c81bf6076f4ce7236d11503f4caf8701aed5aa8a49337370c8db3d77f5666d",
				"width": 400,
				"height": 400,
			},
			{
				"name": "pao1.png",
				"file": "AmazingFeature/resource/images/pao1.png",
				"size": 288423,
				"sha256":
					"04203f6b8d5cb5c4e75729c76eb71fb63133110254df48e6c0cd88c205497a46",
				"width": 500,
				"height": 500,
			},
			{
				"name": "0001_2.png",
				"file": "AmazingFeature/resource/images/0001_2.png",
				"size": 218773,
				"sha256":
					"7f6475c2adc1f23703f87b1e9b4ac784c16dc94c32690394eee8a4cf06c1754b",
				"width": 512,
				"height": 512,
			},
			{
				"name": "0024.png",
				"file": "AmazingFeature/resource/images/0024.png",
				"size": 345193,
				"sha256":
					"b52a8f0d8c79234722bbe6ef3861b1342b206d079401d0f1f76de6946405a92f",
				"width": 512,
				"height": 512,
			},
			{
				"name": "0001_0.png",
				"file": "AmazingFeature/resource/images/0001_0.png",
				"size": 187996,
				"sha256":
					"9d7dc87fbbf12b0febc7f12d5c17a7e7b1a32c95357fa5922a011f1c281c74b5",
				"width": 512,
				"height": 512,
			},
			{
				"name": "0001.png",
				"file": "AmazingFeature/resource/images/0001.png",
				"size": 3687,
				"sha256":
					"62cccb341d9d366de306aab49c6729e9d3c7ae73ac52d6e4551b0df1e5c90e54",
				"width": 512,
				"height": 512,
			},
			{
				"name": "0001_1.png",
				"file": "AmazingFeature/resource/images/0001_1.png",
				"size": 223896,
				"sha256":
					"c0f02cc5f0e034ca9bed2febbdb7f8784015761aadace868499b2ee221f07f51",
				"width": 512,
				"height": 512,
			},
		],
		"streams": [
			{
				"fps": 30,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/hellospring",
						"prefix": "hello_",
						"frames": 90,
						"width": 480,
						"height": 480,
						"size": 1577176,
						"sha256":
							"1456a72ed71e44845120f8860248fba4b324fcd579fbddd5c41d0c3f2521c2b9",
						"digits": 5,
					},
				],
				"paletteAlpha": true,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 126292,
			"sha256":
				"857908844f154ae8e5e2b10266195058694f103e8fbf6f46c8f50d31128b6c8b",
		},
	},
	...LAYER_BORDER_PRESETS,
	{
		"family": "seek",
		"kind": "vinyl-memory",
		"effectId": "7527588338056924441",
		"name": "时光唱片机",
		"resourceId": "7527588338056924441",
		"packageHash": "0449b949fb22985f1b9e618f048a3143",
		"category": "7735",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_filter",
		"secondaryDefault": 0.505,
		"extraControls": [
			{
				"key": "effects_adjust_size",
				"defaultValue": 0.50745156482861,
			},
			{
				"key": "effects_adjust_horizontal_shift",
				"defaultValue": 0.50025,
			},
			{
				"key": "effects_adjust_vertical_shift",
				"defaultValue": 0.5005,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiRoundCorner/xshader/shaderLib/shaderGLES/7094e5583224dcba9aeac6c665d38b34.frag",
			"size": 518,
			"sha256":
				"ac44abbe22d4736745d9779e421ec862e48cc18fb4caf261845d0bd95804de2b",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiAnimSeqLoadAndCrop/xshader/shaderLib/shaderGLES/eade43c2f1bac03288c074b3071433fe.frag",
				"size": 3669,
				"sha256":
					"cad2966ff735e42a7a8216d079ed833dd1f40764b1a19f39e2a711f038209109",
			},
			{
				"file":
					"AmazingFeature/effects/LumiLayer/xshader/shaderLib/shaderGLES/311011f458f3dd960d75dc31e1ae2f74.frag",
				"size": 43233,
				"sha256":
					"046d08e29661630421ed8791452b73cec9460225ce784cf1e3ff462b6b39a9a1",
			},
		],
		"textures": [],
		"streams": [
			{
				"fps": 25,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/11",
						"prefix": "11_",
						"frames": 75,
						"width": 960,
						"height": 540,
						"size": 1289464,
						"sha256":
							"7a148a8375ef80580047268b67e4d3fd248580d0e0aeec9c9f5217389e96a8ff",
						"digits": 5,
					},
				],
				"rgbaAlpha": true,
			},
			{
				"fps": 25,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/12",
						"prefix": "12_",
						"frames": 75,
						"width": 540,
						"height": 960,
						"size": 2090732,
						"sha256":
							"e8c3021c6fb82a71d59eeaff2b03b29f1b9127be68898ca130876362967ef3d0",
						"digits": 5,
					},
				],
				"rgbaAlpha": true,
			},
			{
				"fps": 25,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/13",
						"prefix": "13_",
						"frames": 75,
						"width": 499,
						"height": 1080,
						"size": 2609647,
						"sha256":
							"1f0c55e8df5c33e09cbfdbcd3192d4de57a68a7a3fbb195acb6b187930019310",
						"digits": 5,
					},
				],
				"rgbaAlpha": true,
			},
			{
				"fps": 25,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/5",
						"prefix": "5_",
						"frames": 75,
						"width": 960,
						"height": 540,
						"size": 678697,
						"sha256":
							"3b2df761bcf54760f67fa8cf4ae9cf9975fb60b44e2f0b9157fe63e07dc517cd",
						"digits": 5,
					},
				],
			},
			{
				"fps": 25,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/15",
						"prefix": "15_",
						"frames": 75,
						"width": 960,
						"height": 540,
						"size": 912866,
						"sha256":
							"fd597a4aee2bda8523e6c2eab6c56cd284d15615892d4a8413006d1a56b236f0",
						"digits": 5,
					},
				],
				"rgbaAlpha": true,
			},
			{
				"fps": 25,
				"strips": [
					{
						"directory": "AmazingFeature/resource/seq/2",
						"prefix": "2_",
						"frames": 75,
						"width": 640,
						"height": 360,
						"size": 1523560,
						"sha256":
							"1b685b093886c922bf245cda401dc4dc9bb9a9a527b1a6cbb1cc1923b146d8f5",
						"digits": 5,
					},
				],
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 22978,
			"sha256":
				"bb2c0a9e85a9711255b7e419ef327aed10e03bb2e0cc574c52c005a5792fa196",
		},
	},
] as const;
