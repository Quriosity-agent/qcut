export const SCENE_LAYERS_PRESETS = [
	{
		"family": "seek",
		"kind": "sweep-cross",
		"effectId": "7658197985414630718",
		"name": "横竖扫光",
		"resourceId": "7658197985414630718",
		"packageHash": "0ed68a21757f4a61a8f4242eefd029b5",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.5,
		"fragment": {
			"file": "AmazingFeature/js/ThreeJS/scriptScene.js",
			"size": 18045,
			"sha256":
				"383ffe495b9ded8a03ab32186739ef07e44017adf1e953b774df712d1d9dd102",
		},
		"stages": [
			{
				"file": "AmazingFeature/js/JSSys.js",
				"size": 3614,
				"sha256":
					"18546fb939f22100284d22eeb40f9f57aa8291ee6d4763d711ced03a9b2ed815",
			},
		],
		"textures": [],
	},
	{
		"family": "seek",
		"kind": "ripple-reveal",
		"effectId": "7615184210608917814",
		"name": "水波扩散",
		"resourceId": "7615184210608917814",
		"packageHash": "cfb43682ea43dec918a163a18a768244",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.5,
		"fragment": {
			"file": "AmazingFeature/js/ThreeJS/scriptScene.js",
			"size": 21295,
			"sha256":
				"dfd1590cfd24790f2662f181302ed200cea760964148311413c195dd12c85d53",
		},
		"stages": [
			{
				"file": "AmazingFeature/js/JSSys.js",
				"size": 3614,
				"sha256":
					"18546fb939f22100284d22eeb40f9f57aa8291ee6d4763d711ced03a9b2ed815",
			},
		],
		"textures": [],
	},
	{
		"family": "seek",
		"kind": "flicker-duo",
		"effectId": "7647789244634697001",
		"name": "多彩闪变",
		"resourceId": "7647789244634697001",
		"packageHash": "d1bddc72ee15e8d4580b9da206e8950f",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.5,
		"fragment": {
			"file": "AmazingFeature/js/pp/LumiFlicker/shaders/shaderFrag.js",
			"size": 3565,
			"sha256":
				"aca53058633bdf3305fbb2f171cac41b57f18e16fa861532d7f9e8297cc65726",
		},
		"stages": [
			{
				"file": "AmazingFeature/js/pp/LumiFlicker/FlickerShaderPass.js",
				"size": 4220,
				"sha256":
					"5b8c8b7ac464b7a56184c540c92191e2b7f27696b3847fa18e1746e93548582a",
			},
			{
				"file": "AmazingFeature/js/ThreeJS/scriptScene.js",
				"size": 16822,
				"sha256":
					"5166b364d0b40de23ecd363ef2a1de7251c93b60ed72d9f24d1132dcd10b7ae8",
			},
			{
				"file": "AmazingFeature/js/JSSys.js",
				"size": 3614,
				"sha256":
					"18546fb939f22100284d22eeb40f9f57aa8291ee6d4763d711ced03a9b2ed815",
			},
		],
		"textures": [],
	},
] as const;
