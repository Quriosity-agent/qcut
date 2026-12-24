export const LAYER_PEEL_PRESETS = [
	{
		"family": "seek",
		"kind": "peel-film",
		"effectId": "7503786462115073318",
		"name": "撕拉片",
		"resourceId": "7503786462115073318",
		"packageHash": "22c5f1bb1aac02f195b226c2c8dd9ba6",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_filter",
		"secondaryDefault": 0.75018754688672,
		"extraControls": [
			{
				"key": "effects_adjust_size",
				"defaultValue": 1,
			},
			{
				"key": "effects_adjust_distortion",
				"defaultValue": 0.16666666666667,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiLayer/xshader/shaderLib/shaderGLES/311011f458f3dd960d75dc31e1ae2f74.frag",
			"size": 43233,
			"sha256":
				"046d08e29661630421ed8791452b73cec9460225ce784cf1e3ff462b6b39a9a1",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiPageTurn/shaderLib/shaderGLES/9777e7321ac2ec20ae1a00760883649e.frag",
				"size": 5682,
				"sha256":
					"09e34bf0301da75981a54ca354a674e7d73fceb3041300d8b2354d44fea228a9",
			},
			{
				"file":
					"AmazingFeature/effects/LumiTritone/xshader/shaderLib/shaderGLES/34e0d21ce57121217786d95a4ea964cb.frag",
				"size": 1503,
				"sha256":
					"5d4c5f6b7f65271ea754303257c6e314e202ca32c91f7273dcf79c3f2407bc00",
			},
			{
				"file":
					"AmazingFeature/effects/LumiGaussianBlur/xshader/shaderLib/shaderGLES/fb87d49c516c36d90d1c3bd5cd8dfdc4.frag",
				"size": 4153,
				"sha256":
					"44c9b16e34754437997911f28b52bb2e5013e08cae27f0f8edbba2704ad0ec08",
			},
			{
				"file":
					"AmazingFeature/effects/LumiGaussianBlur/xshader/shaderLib/shaderGLES/3cdb1c4f5b7f78cd677e4d9e4208c2f6.frag",
				"size": 4189,
				"sha256":
					"e29ce68714d322f2caedddba9cab45e4e04f228da584af8273fb26e1d15dc9c7",
			},
			{
				"file":
					"AmazingFeature/effects/LumiLvFilter/xshader/shaderLib/shaderGLES/74da74d35af722ec262a6780de7a132b.frag",
				"size": 1535,
				"sha256":
					"bfdbdc49e7801619e1c637304076bfdcc222a951f9b0a391089dd2536d794846",
			},
			{
				"file":
					"AmazingFeature/effects/LumiWarp/xshader/shaderLib/shaderGLES/f12d38bdfdd42243373bca2849a9445f.frag",
				"size": 4786,
				"sha256":
					"e2a2846f8d7b505d50bc17913c8f77284f038acf4f0b479a2a7e6f1846192d6b",
			},
			{
				"file":
					"AmazingFeature/effects/LumiWarp/xshader/shaderLib/shaderGLES/f12d38bdfdd42243373bca2849a9445f.vert",
				"size": 18857,
				"sha256":
					"b50dbfdd693a099a22debae8eaf0262ba39b846cd3cd52a3a38d37b872e71a55",
			},
			{
				"file": "AmazingFeature/effects/LumiWarp/mesh/plane.mesh",
				"size": 473308,
				"sha256":
					"2e33101df6ac0e4ce4b45cf35d5c33fb1807bcc4b70dd14b629efafe31a364b9",
			},
		],
		"textures": [
			{
				"name": "LumiSolidColor#2B2826FF.png",
				"file": "AmazingFeature/resource/images/LumiSolidColor#2B2826FF.png",
				"size": 70,
				"sha256":
					"243266d1383d75f5d3a2c0f8339174c1006efaddb9deb87d7c8a46f56d23c9dc",
				"width": 1,
				"height": 1,
			},
			{
				"name": "shadow.png",
				"file": "AmazingFeature/resource/images/shadow.png",
				"size": 5077,
				"sha256":
					"34d70df17f86f88736e9b7ebf1169195143bf686812dbf14dbdd696e54d397dc",
				"width": 400,
				"height": 200,
			},
			{
				"name": "800Kuang--.png",
				"file": "AmazingFeature/resource/images/800Kuang--.png",
				"size": 794868,
				"sha256":
					"389943a59ee20cc826339a4206f22c2e88e971128e37b6d5ea5457ca239f50dd",
				"width": 920,
				"height": 920,
			},
			{
				"name": "Light.png",
				"file": "AmazingFeature/resource/images/Light.png",
				"size": 12285,
				"sha256":
					"d0b42212d668135be575f9a5bd2d731d3dcf89ad9334e63453dfe933addaa3e0",
				"width": 400,
				"height": 90,
			},
			{
				"name": "lut0.png",
				"file": "AmazingFeature/resource/images/lut0.png",
				"size": 297836,
				"sha256":
					"f7b97615d8e2eb6675fd02bfff096d0c0a7cdad95a8ab20204ecae422f822fd9",
				"width": 512,
				"height": 512,
			},
			{
				"name": "800ajDJ.png",
				"file": "AmazingFeature/resource/images/800ajDJ.png",
				"size": 38447,
				"sha256":
					"9ee1db484ec2eb488344831bac1066ddb63b75617ff6f0d684e7130087fd1c8f",
				"width": 800,
				"height": 800,
			},
			{
				"name": "800Kuang920.png",
				"file": "AmazingFeature/resource/images/800Kuang920.png",
				"size": 113255,
				"sha256":
					"f2aa607d1a9a7e194bf0ca7a39d8e46f481e812ee13a0e4cfdb46490281c4845",
				"width": 920,
				"height": 920,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 36727,
			"sha256":
				"a9bee67cdfd49dfaba8dfd3606d82e6c5c0c722f2a4c07bef176bbf68d4e22fc",
		},
	},
] as const;
