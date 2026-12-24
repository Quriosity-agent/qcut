export const LAYER_PORTAL_PRESETS = [
	{
		"family": "seek",
		"kind": "record-vortex",
		"effectId": "7633727082882682148",
		"name": "唱片漩涡",
		"resourceId": "7633727082882682148",
		"packageHash": "4f04dd79bab2ad8ac5d797a52315f712",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiCCLens/MatAndShader/shaderLib/shaderGLES/7f91a6ce8364275d741b7620ad5dcb1e.frag",
			"size": 1702,
			"sha256":
				"41a89ac97f786f4e19ecc1970abd9d1afdcf5debea8b7262c4088dea84c51827",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiBCC_Prism/xshader/shaderLib/shaderGLES/bafaa0ad87de182eb87df42c43abae73.frag",
				"size": 4734,
				"sha256":
					"ef5921ce75d7f340cb27936fd6177ce6fb2407c1d8e9e4184c79873f42da20a6",
			},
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
				"size": 43107,
				"sha256":
					"7180e121af3b227d3dd7b4a5baa8ec9dbadb329151af98cd8898b68de4b3f713",
			},
		],
		"textures": [],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 15248,
			"sha256":
				"6d3ca338f549468d3c57cff8d315e7a1a4dcbed31a5c6e448d97a1c3a89c2608",
		},
		"clips": [
			{
				"file": "AmazingFeature/resource/video/123.mp4",
				"size": 77976,
				"sha256":
					"f88a206cc3c7eb52560383d5936b85b5f9249174725c11440f469d712130e90c",
				"width": 1080,
				"height": 1080,
				"frames": 90,
				"fps": 30.0,
				"packed": false,
			},
			{
				"file": "AmazingFeature/resource/video/sp.mp4",
				"size": 2074978,
				"sha256":
					"ffc4ded71b35544a1e22765ded11cc07f02ed255b8c0fd13b3e1ebf8f7c9660c",
				"width": 720,
				"height": 720,
				"frames": 60,
				"fps": 30.0,
				"packed": false,
			},
		],
	},
	{
		"family": "seek",
		"kind": "static-fault",
		"effectId": "7628201087215979838",
		"name": "故障噪点",
		"resourceId": "7628201087215979838",
		"packageHash": "3347c9a67680e2c17fd13d1261f44387",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_noise",
		"secondaryDefault": 0.25,
		"extraControls": [
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 0.4,
			},
			{
				"key": "effects_adjust_horizontal_chromatic",
				"defaultValue": 0.6,
			},
			{
				"key": "effects_adjust_texture",
				"defaultValue": 1,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiDisplacementMap/xshader/shaderLib/shaderGLES/c51583c9c5339655d5b0604dfc68eabc.frag",
			"size": 1902,
			"sha256":
				"f03b8813151e4a3470a8db4100aa48a0ba982b9fd40b1bc5043e7e684dc8b4fd",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiChromaticAberration/xshader/shaderLib/shaderGLES/28ca007346d7379f4aebbb10fc2fa522.frag",
				"size": 513,
				"sha256":
					"bba6e635b5425cddea85146d3616fffc735e337fc1a82a7be5ecf7fab43656b0",
			},
			{
				"file":
					"AmazingFeature/effects/LumiGrain/xshader/shaderLib/shaderGLES/0d3fc0dcc16db2811be4a42932edc626.frag",
				"size": 9648,
				"sha256":
					"f826b5b534034a8349d93ab9619970518958631687b7d63d4808cb69f7a3d4a9",
			},
			{
				"file":
					"AmazingFeature/effects/LumiGrain/xshader/shaderLib/shaderGLES/4655be94f167949b3426f1f4e7ae5bb5.frag",
				"size": 179,
				"sha256":
					"ea1a765ebd50bc98aea4f3b07014e8977132dee1920dc9235165ba6744f25890",
			},
			{
				"file":
					"AmazingFeature/effects/LumiGrain/xshader/shaderLib/shaderGLES/847a19bc5e2503579bbda7a07e2144b4.frag",
				"size": 4027,
				"sha256":
					"1a337c7a3b9c9157d4a9748f3de585023e172bc4f9ef32e941706597ca3ced5a",
			},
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
				"size": 7105,
				"sha256":
					"57b0d3a4fb4ccce838ee5209d16ffc75d46a796af745abe9e5f1a318d24374ed",
			},
		],
		"textures": [
			{
				"name": "grid.png",
				"file": "AmazingFeature/resource/images/grid.png",
				"size": 219721,
				"sha256":
					"58d3a69a397108799a526eef848624841e09c8bf34713d31e91cb32e2f879d79",
				"width": 1280,
				"height": 1280,
			},
			{
				"name": "mask.png",
				"file": "AmazingFeature/effects/LumiDisplacementMap/image/mask.png",
				"size": 2392,
				"sha256":
					"413eaf2ee8b3f59b6cadd531c83a3452285b9a55e9bff7f9982dfa950f727313",
				"width": 256,
				"height": 256,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 11323,
			"sha256":
				"c0577baef7d39adced5082847b00b1de74b2871226e41284e4791df4ff250d14",
		},
		"clips": [
			{
				"file": "AmazingFeature/resource/video/c.mp4",
				"size": 1488485,
				"sha256":
					"b4e022bd778a93439ba09ab38153bcf9afb580a5bd908916ed19f81343102bba",
				"width": 996,
				"height": 560,
				"frames": 60,
				"fps": 30.0,
				"packed": false,
			},
		],
	},
] as const;
