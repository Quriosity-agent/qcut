export const SCENE_COLLAPSE_PRESETS = [
	{
		"family": "seek",
		"kind": "scene-collapse",
		"effectId": "7575055068576107838",
		"name": "画面崩塌",
		"resourceId": "7575055068576107838",
		"packageHash": "e0d1adb352ee6eba84abd3c572950c5d",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.5,
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiVATPBRDouble/xshader/shaderLib/shaderGLES/ad55877d65df2abbad062d64511ed88c.frag",
			"size": 20440,
			"sha256":
				"33403929342d44117cd27b555eeed1b1487bfe1718cf405bf3d237dcd6e3184e",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiFXAA/xshader/shaderLib/shaderGLES/376d1e43ef10ad0cb092fe7e5d9e6b98.frag",
				"size": 9671,
				"sha256":
					"d97459c7aeaf6ca5e737ebe9ce69b7e98fc3293e753000e12482036dd2e10126",
			},
			{
				"file": "AmazingFeature/resource/models/Collection.fbx.model",
				"size": 215355,
				"sha256":
					"50e4e54e4c079ac1dddb5b23c8602a013a086baf5062ed7dfe1c1ecbc3694ff1",
			},
			{
				"file": "AmazingFeature/resource/images/Collection_vat.exr.texture",
				"size": 3146462,
				"sha256":
					"8036114f1279514cd774ec8910f68548738b56aea37962ddc9de9295124f2998",
			},
			{
				"file": "AmazingFeature/resource/images/Collection_vnrm.exr.texture",
				"size": 3146464,
				"sha256":
					"70a5cc6310d7a475503de7113628d1637deb5a4c18c3efe39e114593b8baa2a9",
			},
		],
		"textures": [],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 7200,
			"sha256":
				"ad94d4aabbefb21181cb99d2b18378c27017d2590dd747dac5d4930c986fb923",
		},
	},
] as const;
