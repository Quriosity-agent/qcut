export const SEEK_LIGHTING_PRESETS = [
	{
		"family": "seek",
		"kind": "opening-bokeh",
		"effectId": "7399492981171965199",
		"name": "超大光斑",
		"resourceId": "7171321435200164383",
		"packageHash": "f56f4613033c9360adfc17e7aa82cac8",
		"category": "7728",
		"vip": true,
		"slider": "effects_adjust_size",
		"defaultValue": 1,
		"secondarySlider": "effects_adjust_number",
		"secondaryDefault": 0.1,
		"extraControls": [
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 0.6,
			},
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.6,
			},
			{
				"key": "effects_adjust_filter",
				"defaultValue": 0.2,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/808a5d66895e9796825626288ef44a3a/shaderGLES/3c6aefd7e13f461b0ec43db1f2849c4b.frag",
			"size": 2209,
			"sha256":
				"737ec68a61ae136bb3abba923d20604b34e6de2c37f31258c2dcd10e7bf6eb51",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/6c20c229e2d913dfc6436d399c95cc9d/shaderGLES/fe0320c5eca7dd3c206145472ec8263e.frag",
				"size": 3852,
				"sha256":
					"914917a4d9fe754c5eef0ced2d5228b1fe106e713de7b82b630371d0f0ec69b5",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/36983cc5cf117a111103b17834e71eb8/shaderGLES/a94b99ffac7e730d98b8e4ddb718a797.frag",
				"size": 4622,
				"sha256":
					"2dee03090717903a3e1440bf9f90599166fcfbb5f5a8c5003984f04aa3bec378",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/0ed66f2ac85a2affea610bde3110f942/shaderGLES/cf6077b42e607a036f87b7a27b8250d3.frag",
				"size": 173,
				"sha256":
					"95901e6f66ef19235a102bba87f1a277a717ff1195f33dc9b3c5de1f1fcd77bf",
			},
		],
		"textures": [
			{
				"name": "filter.png",
				"file": "AmazingFeature/image/filter.png",
				"size": 314362,
				"sha256":
					"9cfff1f594aebc0fc60ef37e914b904747b1ccab85de4a9ac594763631432171",
				"width": 512,
				"height": 512,
			},
			{
				"name": "noise.png",
				"file": "AmazingFeature/image/noise.png",
				"size": 203143,
				"sha256":
					"1c543fee123854dc58ff42d70c62b0e62b382882fcee07780945ddaec38a6b0a",
				"width": 1024,
				"height": 1024,
			},
		],
	},
	{
		"family": "seek",
		"kind": "timeline-display",
		"effectId": "7568825032756006153",
		"name": "时间轴",
		"resourceId": "7568825032756006153",
		"packageHash": "331d590986e3dd4992020c456a4f7bb3",
		"category": "39654",
		"vip": true,
		"slider": "effects_adjust_sharpen",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0.75,
		"extraControls": [
			{
				"key": "effects_adjust_range",
				"defaultValue": 0.95,
			},
			{
				"key": "effects_adjust_horizontal_shift",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_vertical_shift",
				"defaultValue": 0.12,
			},
			{
				"key": "effects_adjust_color",
				"defaultValue": 0,
			},
			{
				"key": "effects_adjust_background_animation",
				"defaultValue": 1,
			},
			{
				"key": "effects_adjust_luminance",
				"defaultValue": 1,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/xshader/shaderLib/shaderGLES/f80bac5277a074399e4f873fa93e9c40.frag",
			"size": 7974,
			"sha256":
				"c5cc7674214148af402661211e268faf24f606d2d170cdc40b788b823bed1b01",
		},
		"stages": [],
		"textures": [
			{
				"name": "Barlow_128.png",
				"file": "AmazingFeature/image/Barlow_128.png",
				"size": 23584,
				"sha256":
					"a912b87ea8392346b326b6dbc10a1d3bc196530b41a5728756ccc9872bd36d51",
				"width": 1536,
				"height": 128,
			},
			{
				"name": "Barlow_32.png",
				"file": "AmazingFeature/image/Barlow_32.png",
				"size": 4756,
				"sha256":
					"f530ae9371f12efb29d65b03ff249da8a8b09035ea1fc2428b5987037cf5e27d",
				"width": 384,
				"height": 32,
			},
			{
				"name": "Barlow_64.png",
				"file": "AmazingFeature/image/Barlow_64.png",
				"size": 10187,
				"sha256":
					"efd0146a211efaa04b0358865d264ab0055a28a10ed7084bed0036eec5597b96",
				"width": 768,
				"height": 64,
			},
			{
				"name": "Helvetica_128.png",
				"file": "AmazingFeature/image/Helvetica_128.png",
				"size": 23357,
				"sha256":
					"9eab3df46e17922a25c50db24b291ad8cc6dc4e796e833a72585de1844d31e49",
				"width": 1536,
				"height": 128,
			},
			{
				"name": "Helvetica_32.png",
				"file": "AmazingFeature/image/Helvetica_32.png",
				"size": 4602,
				"sha256":
					"301caa64d17dc4cf55190581b792b4a062f58d71ebaa22c1a2d284c9258d57d8",
				"width": 384,
				"height": 32,
			},
			{
				"name": "Helvetica_64.png",
				"file": "AmazingFeature/image/Helvetica_64.png",
				"size": 9862,
				"sha256":
					"43232a042fa9bb2f4ce0236b26194eba522dc20967d41d90528a9644c8abedaa",
				"width": 768,
				"height": 64,
			},
			{
				"name": "Soap_128.png",
				"file": "AmazingFeature/image/Soap_128.png",
				"size": 25097,
				"sha256":
					"a0b1068e8c34be69e06178b5833d8165b880b603a0fd5ec7ce137f188832e35d",
				"width": 1536,
				"height": 128,
			},
			{
				"name": "Soap_32.png",
				"file": "AmazingFeature/image/Soap_32.png",
				"size": 4898,
				"sha256":
					"63ff77dc31626eaf3f23d87446d43ff66aa609a7494a9e1e9e91ac7a29237a59",
				"width": 384,
				"height": 32,
			},
			{
				"name": "Soap_64.png",
				"file": "AmazingFeature/image/Soap_64.png",
				"size": 10462,
				"sha256":
					"84bf1e2869a131ae008f908a3aedd13e2096d3e9fde845ff49a2bb04bed1da44",
				"width": 768,
				"height": 64,
			},
			{
				"name": "Tronica_128.png",
				"file": "AmazingFeature/image/Tronica_128.png",
				"size": 7014,
				"sha256":
					"f673d4d0afe48e41bfe46c4d2fe3c8dce30c2631ee9d141679eb0f1301f479c1",
				"width": 1536,
				"height": 128,
			},
			{
				"name": "Tronica_32.png",
				"file": "AmazingFeature/image/Tronica_32.png",
				"size": 2103,
				"sha256":
					"66e610f5c3db2f34859c21784b4d338e902e8adab657957d4f9b8b9d61488c60",
				"width": 384,
				"height": 32,
			},
			{
				"name": "Tronica_64.png",
				"file": "AmazingFeature/image/Tronica_64.png",
				"size": 3203,
				"sha256":
					"e4632b3cc17bc66ca1aabc07675e1936e53fee5111d2f3079124af546d5f1ee4",
				"width": 768,
				"height": 64,
			},
			{
				"name": "Zapfino_128.png",
				"file": "AmazingFeature/image/Zapfino_128.png",
				"size": 25095,
				"sha256":
					"945de8e1790388ff360e388809525dbdb1d921a121c33f5cf4cc7ecb06bd3837",
				"width": 1536,
				"height": 128,
			},
			{
				"name": "Zapfino_32.png",
				"file": "AmazingFeature/image/Zapfino_32.png",
				"size": 4205,
				"sha256":
					"843e6dcaf99d0d16d37fc1ac593f1e16f28c47b044d0ad04b3e3545eeda625bd",
				"width": 384,
				"height": 32,
			},
			{
				"name": "Zapfino_64.png",
				"file": "AmazingFeature/image/Zapfino_64.png",
				"size": 9739,
				"sha256":
					"7ad897560758cf3ae25df3e2d8be300bcf8224ac76a893cf7f4731f82f99b6a6",
				"width": 768,
				"height": 64,
			},
			{
				"name": "point.png",
				"file": "AmazingFeature/image/point.png",
				"size": 2477,
				"sha256":
					"588b20e0a80feb1abe19619ebf39dbc947fea2df0805896ac50773408ba652c5",
				"width": 128,
				"height": 128,
			},
		],
	},
	{
		"family": "seek",
		"kind": "film-projector",
		"effectId": "7399494138283953443",
		"name": "放映机",
		"resourceId": "7067049946049942030",
		"packageHash": "2370359b3e1bbdd4a6099b2be031305b",
		"category": "7731",
		"vip": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.77,
		"secondarySlider": "effects_adjust_filter",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 0.55,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/6be5b39df935f3019189d779acd08c5d/shaderGLES/586385d2d0fa02407c1eaee249988f00.frag",
			"size": 3079,
			"sha256":
				"3f4e4af4e00292f4469e74712a0e394b68245b6101d3a21cdf652f85e45a2778",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/d159a58b343eb6a90b5e732121b5ea96/shaderGLES/54abff223c901fbe9f303b572d4e8e90.frag",
				"size": 421,
				"sha256":
					"3cac2eb742828c13bba574248c9684e79ed092f4940a9d8bc69c04817c9311c0",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/6283e32c1619403478318a9e5cf2becd/shaderGLES/57ad09bc7241474f15a14eb7e9aaed82.frag",
				"size": 1525,
				"sha256":
					"0f27f4f479866c19ecfd248d70c89e6a3439532419df4b6a751ef3bb5cd79476",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/36433943cb2aea47797400dc4ac0fdfe/shaderGLES/7277ddff45e0c6ea85a43383c866e523.frag",
				"size": 1690,
				"sha256":
					"5847161280b019dcfc1cdce255c7e040b0fbe848bd2137e7540e72a8e081c407",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/6be5b39df935f3019189d779acd08c5d/shaderGLES/586385d2d0fa02407c1eaee249988f00.vert",
				"size": 894,
				"sha256":
					"9c2b2c5badbdfa705707dbc0505d2ea11210c90123e45fd295f256f3f5062acd",
			},
		],
		"textures": [
			{
				"name": "filter.png",
				"file": "AmazingFeature/image/filter.png",
				"size": 312216,
				"sha256":
					"589583c82708baf79af03147f596fd5d893a826b26566de7b6210e78c97aad3f",
				"width": 512,
				"height": 512,
			},
		],
	},
	{
		"family": "seek",
		"kind": "water-reflection",
		"effectId": "7399491501362810147",
		"name": "水中倒影",
		"resourceId": "7117177732395438629",
		"packageHash": "71c261b20cb54b4b3082b443ca56c867",
		"category": "39539",
		"vip": true,
		"slider": "effects_adjust_vertical_shift",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_speed",
		"secondaryDefault": 0.3352999985218048,
		"extraControls": [
			{
				"key": "effects_adjust_filter",
				"defaultValue": 1,
			},
			{
				"key": "effects_adjust_size",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_distortion",
				"defaultValue": 0.7,
			},
		],
		"fragment": {
			"file": "AmazingFeature/xshader/pass0.frag",
			"size": 522,
			"sha256":
				"f349c32500506b3021fa29fa56cdc8062d137d39468dcdd3e3ce9997c02b8a35",
		},
		"stages": [
			{
				"file": "AmazingFeature/xshader/mid.frag",
				"size": 619,
				"sha256":
					"0da23ac883b638c4ac93c825da3286601bf6424df2db1e9ce430d42741a2bd04",
			},
			{
				"file": "AmazingFeature/xshader/pass1.frag",
				"size": 2389,
				"sha256":
					"6af88f953075673a639fd805b7eb054cf55de2e230b19f7b9d1f1c4e26111750",
			},
		],
		"textures": [
			{
				"name": "filter.png",
				"file": "AmazingFeature/image/filter.png",
				"size": 234669,
				"sha256":
					"66feb55a7de2826c77ba4da20775c886bd9fd6cfdbfa0e6b9736b405b197c64f",
				"width": 512,
				"height": 512,
			},
		],
	},
] as const;
export type LightingKind = (typeof SEEK_LIGHTING_PRESETS)[number]["kind"];
