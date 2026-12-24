export const LAYER_HANDHELD_PRESETS = [
	{
		"family": "seek",
		"kind": "camera-stencil",
		"effectId": "7447351621207462426",
		"name": "相机框抖动",
		"resourceId": "7447351621207462426",
		"packageHash": "aa7ee627cd11bbf4d8c83ae2b90f59ca",
		"category": "7733",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"fragment": {
			"file":
				"AmazingFeature/effects/LumiGrain/xshader/shaderLib/shaderGLES/0d3fc0dcc16db2811be4a42932edc626.frag",
			"size": 9490,
			"sha256":
				"dbd240aa78701a47e840b35f0ece716b2b4099a233f9ce9a66ab0da570a7c9aa",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/effects/LumiRadialBlur/xshader/shaderLib/shaderGLES/078b41396c1521b926ec401d755e6e20.frag",
				"size": 5483,
				"sha256":
					"c8fddd41df189f97a88e639775cfa09c5682e5818be342a53cfc1a6e0b3e8547",
			},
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
				"name": "Film Frame.png",
				"file": "AmazingFeature/resource/images/Film Frame.png",
				"size": 11415,
				"sha256":
					"b2cb1221cfd8dee2b4038b325bbe7ae2d7a354615a8609491f8fd0e9bc030fba",
				"width": 1280,
				"height": 720,
			},
			{
				"name": "Mask.png",
				"file": "AmazingFeature/resource/images/Mask.png",
				"size": 9161,
				"sha256":
					"00874bc103afd11e3e1c1cfb99c695bb9022221f62e65770f41a7bb1d38ce15a",
				"width": 1280,
				"height": 720,
			},
			{
				"name": "Top Frame.png",
				"file": "AmazingFeature/resource/images/Top Frame.png",
				"size": 6399,
				"sha256":
					"5815c185471031bda00632b32e3dadde36ef5996695301f2ba84ca0fa78bee3f",
				"width": 1280,
				"height": 720,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 10692,
			"sha256":
				"aae7007e8c7248239d8da95af5c2068411b5ac0b7d805f6fd8e4edbd3a101e3f",
		},
	},
] as const;
