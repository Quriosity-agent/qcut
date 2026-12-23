export const SEEK_OPTICS_PRESETS = [
	{
		"family": "seek",
		"kind": "fisheye-strip",
		"effectId": "7399491456303402274",
		"name": "鱼眼 II",
		"resourceId": "7023664868083372580",
		"packageHash": "23a15eebb693cde866db60c0fc60f24a",
		"category": "7728",
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0,
		"secondarySlider": "effects_adjust_filter",
		"secondaryDefault": 1,
		"extraControls": [
			{
				"key": "effects_adjust_range",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_size",
				"defaultValue": 1,
			},
			{
				"key": "effects_adjust_distortion",
				"defaultValue": 0.8,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/ec8d60d75d5185690429d9eb0b1ca0e9/shaderGLES/0ab80a43405da5cb990949c243714db6.frag",
			"size": 1369,
			"sha256":
				"6d4c556ddbee840150c457bebff6b5da947b234a855c027d3de9a78db217e5ab",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/0d50d7c62ef3389a3895277fd81b8b5c/shaderGLES/022dae47b5f075de9ef25f61e387dc98.frag",
				"size": 2688,
				"sha256":
					"0906246a5fb6ea2b630bcedc1aef9ac6e6460b5af745d915281c092e66e1313d",
			},
		],
		"textures": [
			{
				"file": "AmazingFeature/image/filter.png",
				"size": 368178,
				"sha256":
					"73f038add11dafc04fd0dd3fe9c9a01c4fc9587bf1181cd4f4ae1d5311c2c66e",
				"name": "lut",
				"width": 512,
				"height": 512,
			},
			{
				"file": "AmazingFeature/image/outline.png",
				"size": 25953,
				"sha256":
					"28e9ec49ece32fd0658875fceef54ec985ee1c047729d561fb2a4324b0c1447f",
				"name": "outline",
				"width": 1024,
				"height": 1024,
			},
		],
	},
	{
		"family": "seek",
		"kind": "fisheye-rim",
		"effectId": "7399496721065151784",
		"name": "鱼眼 III",
		"resourceId": "7051881765975101983",
		"packageHash": "0cccc8756ae3cce1683a20ac280325b8",
		"category": "7728",
		"vip": true,
		"slider": "effects_adjust_color",
		"defaultValue": 0,
		"secondarySlider": "effects_adjust_filter",
		"secondaryDefault": 0.699999988079071,
		"extraControls": [
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 0,
			},
			{
				"key": "effects_adjust_distortion",
				"defaultValue": 1,
			},
			{
				"key": "effects_adjust_range",
				"defaultValue": 0.30000001192092896,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/f992d037644ee46cd3d8230b71b40f7e/shaderGLES/ec3b6231bfed868066813f977a2d2191.frag",
			"size": 1329,
			"sha256":
				"9be7acbe7647371b83ea9c8897e7971a9451a897c2483e05fbbe60748c825144",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/3b53ee670207fac66710ade43db801c1/shaderGLES/920fbe6224498449a32787fb70a67f5a.frag",
				"size": 2805,
				"sha256":
					"8c17ab6e18ce2986307046b273e23f64d3eeb5879ae719e48d85f4d3de36618a",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/cc38922a9d77a902cd2228154733a929/shaderGLES/1a16adbdc0b1b9aaa64094a74c5e6678.frag",
				"size": 2483,
				"sha256":
					"e0ee85681b4087365c414086b44fc9978bdbec1140d3d1a87a382db545a9b6c9",
			},
		],
		"textures": [
			{
				"file": "AmazingFeature/image/filter.png",
				"size": 292721,
				"sha256":
					"4fb58743272260ecb88c681ffcc03fe8bb1ef666e4f51baa42575f46b54f726c",
				"name": "lut",
				"width": 512,
				"height": 512,
			},
		],
	},
] as const;
export type OpticsKind = (typeof SEEK_OPTICS_PRESETS)[number]["kind"];
