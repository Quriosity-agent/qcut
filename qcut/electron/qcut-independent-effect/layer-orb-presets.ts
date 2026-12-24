export const LAYER_ORB_PRESETS = [
	{
		"family": "seek",
		"kind": "spinning-orb",
		"effectId": "7399494798111034664",
		"name": "旋转圆球",
		"resourceId": "7382147305350107700",
		"packageHash": "4ed8cc12266d5d635e61c942e9539d47",
		"category": "7728",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_color",
				"defaultValue": 1,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/c653fad54e52db192125d61d66108775/shaderGLES/76c95839dd8b0504c441ba9bf45427ba.frag",
			"size": 5483,
			"sha256":
				"c8fddd41df189f97a88e639775cfa09c5682e5818be342a53cfc1a6e0b3e8547",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/d21126503d10a119a67fc95631124e88/shaderGLES/e91c5b6995cff589037e0724fbc181db.frag",
				"size": 6214,
				"sha256":
					"28216a34e9ed7575e982d9a43b2eb9121417b3ee46a319f431ad14eff9cf8658",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/3b7a1d948c31f1a77e7526dde888e805/shaderGLES/818d1d593621f37fd3f23de18599ad96.frag",
				"size": 2816,
				"sha256":
					"50a1140c57a16551f3531a67a03750f5874de98e7e4a06e00c102ff9bf9940d5",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/064a754a866bc5133c7acfcdb3ed9130/shaderGLES/605378a696b6ea30a851169afc8270ee.frag",
				"size": 3433,
				"sha256":
					"fa7f639cb28f3bd11be105762976f86b2569ca74d90134032a308b02deecf63e",
			},
		],
		"textures": [
			{
				"name": "YQ .png",
				"file": "AmazingFeature/resource/images/YQ .png",
				"size": 30945,
				"sha256":
					"e643c390fcbf48b98759455ae0d13bceb6d111848b725cc30dede0173dafc1c4",
				"width": 1280,
				"height": 1280,
			},
			{
				"name": "D.png",
				"file": "AmazingFeature/resource/images/D.png",
				"size": 539587,
				"sha256":
					"de705d110447e5ab1855d88daea5b246a85cea8dd2fda66bddb49e60e5089529",
				"width": 1280,
				"height": 1280,
			},
			{
				"name": "Lingt.png",
				"file": "AmazingFeature/resource/images/Lingt.png",
				"size": 35620,
				"sha256":
					"2e583901c6d7d4fdf44a58848b1a1f1a4b1fd8dc403fc22d0af80d5bf2a00b36",
				"width": 600,
				"height": 600,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/LumiFamily/LumiExportData.lua",
			"size": 20161,
			"sha256":
				"b7fd8de323df4107bd6d2514cde4653083a4cb2c1788c5bc18e4ff6c37e15d55",
		},
	},
] as const;
