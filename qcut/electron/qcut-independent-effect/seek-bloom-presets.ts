export const SEEK_BLOOM_PRESETS = [
	{
		"family": "seek",
		"kind": "soft-lens-glow",
		"effectId": "7399495930849824000",
		"name": "柔和辉光",
		"resourceId": "7249209626829263421",
		"packageHash": "9468e8ed60a3f67be9666e344c93454b",
		"category": "39547",
		"vip": true,
		"slider": "effects_adjust_luminance",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_range",
		"secondaryDefault": 0.55,
		"extraControls": [
			{
				"key": "effects_adjust_size",
				"defaultValue": 0.25,
			},
			{
				"key": "effects_adjust_color",
				"defaultValue": 0,
			},
			{
				"key": "effects_adjust_filter",
				"defaultValue": 1,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/b55c7cdffe4fae199c549086e263350b/shaderGLES/b16965f6c55dd6ea9e97c12b3a19d24a.frag",
			"size": 982,
			"sha256":
				"077aba731fb4d1d23f73b2340206211e228bad0c59b528d8553c97467ca06630",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/bc6c48c6aa0d7519536bad6ddd54f309/shaderGLES/eaa80b43abdb99c411529915366455d4.frag",
				"size": 1200,
				"sha256":
					"774fbaa1fd058310e9b453f64a6f1c281fe1e2427facad87027de206fa4418e7",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/5449e2607ebbb18fd07bf5f3c5c4ffea/shaderGLES/ea8224b36a9490935d5043653825034a.frag",
				"size": 2470,
				"sha256":
					"57c0d6a09d8bd5b6d542b8553770ffad722a5b7fe23a1dea384fa31e457b72fb",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/ee82b3d75af8ee7dac228df468d6ecee/shaderGLES/ef1822c65213698c223b7742829c6e15.frag",
				"size": 2449,
				"sha256":
					"ca83241b80626d83f5f039e03a09e0dafd7e41dd7cbc1445c9258ea53fec55f8",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/863e5fa99ce13b1a98a18e1753aaea4d/shaderGLES/ee3c6da053b964d5ca46746f469f58c6.frag",
				"size": 2470,
				"sha256":
					"d3147382b69fcdcbe02b165b2e42988a37bc2793df82cfd26e1c015b1fb64cc8",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/f52b4af5df9f24f2b21b4b9a93fbb0c0/shaderGLES/03d591568b23dcdb1c8b8979930475b6.frag",
				"size": 2449,
				"sha256":
					"897e98b5d4709400a8fcdbc9178947d961fb57b3de69913d6b9f55fc33134fa3",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/93f10f6721cf2e242f4c7e563638c8ee/shaderGLES/f2671d7d88d66582a72fb3ea5ca7bf75.frag",
				"size": 3189,
				"sha256":
					"141648f54d3e1ff9f384103df1d6c7f46838eb19696fccd64e552dd846951f99",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/2b2a74560a9da4364ab7dd7ec68a3859/shaderGLES/d0d4610f273aee4438186cb2b33173fe.frag",
				"size": 250,
				"sha256":
					"17f66cede68df6a00e90db0d2fba26bec6592db5f1c066bffa25fa7b9c62e712",
			},
		],
		"textures": [
			{
				"name": "filter4.png",
				"file": "AmazingFeature/image/filter4.png",
				"size": 43697,
				"sha256":
					"7b09e7f7ade626a2d9f4b47db96230e5b9a702395294d8c43f601d20965d8625",
				"width": 512,
				"height": 512,
			},
			{
				"name": "filter1.png",
				"file": "AmazingFeature/image/filter1.png",
				"size": 144611,
				"sha256":
					"dfa25ec6e97c9cfab72ab99cc142e4365ff2871891c54e1a0d7cfc1c6775b5db",
				"width": 512,
				"height": 512,
			},
			{
				"name": "filter2.png",
				"file": "AmazingFeature/image/filter2.png",
				"size": 243400,
				"sha256":
					"d69c307ab663633ebe441ef22bfadd2ca5152e4ec70b3545862fcd79ec499206",
				"width": 512,
				"height": 512,
			},
			{
				"name": "filter3.png",
				"file": "AmazingFeature/image/filter3.png",
				"size": 5596,
				"sha256":
					"e5a5c19668831e2237e8b07bc2362cf871b214de8a8d09c983e44bfdedfa9484",
				"width": 512,
				"height": 512,
			},
			{
				"name": "color3.png",
				"file": "AmazingFeature/image/color3.png",
				"size": 4375,
				"sha256":
					"9c60901c941101ba2942fa6ce930c0865db4acc8e258fe62027e612dd3c992f1",
				"width": 500,
				"height": 50,
			},
			{
				"name": "color4.png",
				"file": "AmazingFeature/image/color4.png",
				"size": 14137,
				"sha256":
					"4dea19a59356cb340a2d44df4cff2f645ec9574203b9569e6282eacd63fe94c6",
				"width": 500,
				"height": 50,
			},
		],
		"animation": {
			"file": "AmazingFeature/lua/SeekModeScript.lua",
			"size": 77415,
			"sha256":
				"06c2db1c5785b3bc80aec6ba086471bac4873cc586eb50bf6b805b79b94fb232",
		},
	},
] as const;
