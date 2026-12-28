export const IXUS = {
	"family": "portrait-effect",
	"kind": "portrait-ixus",
	"effectId": "7399496455771229474",
	"name": "IXUS",
	"resourceId": "7213660933942415930",
	"packageHash": "7123026bc4cd992f4a6df0738d62550d",
	"category": "5913750",
	"vip": true,
	"defaultDurationMs": 3000,
	"requiresMatte": true,
	"slider": "effects_adjust_intensity",
	"defaultValue": 0.44,
	"secondarySlider": "effects_adjust_texture",
	"secondaryDefault": 0.3,
	"extraControls": [
		{
			"key": "effects_adjust_filter",
			"defaultValue": 1,
		},
		{
			"key": "sticker",
			"defaultValue": 1,
		},
		{
			"key": "effects_adjust_blur",
			"defaultValue": 0.15,
		},
	],
	"script": {
		"segments": ["AmazingFeature", "lua", "SnapLRControllerSystem.lua"],
		"size": 10040,
		"sha256":
			"638303986a56ef0041ec61f4369f486d5f6f811aeba191f4b991059db785cb7e",
	},
	"images": [
		{
			"segments": ["AmazingFeature_Skin", "image", "filter_bg.png"],
			"size": 206402,
			"sha256":
				"7c2e35bfbbbbae1911e1df0ab4848c89303419e0d461851de8a979cd139dd103",
			"width": 512,
			"height": 512,
		},
		{
			"segments": ["AmazingFeature_noise", "image", "noise.png"],
			"size": 470911,
			"sha256":
				"e8bfb22a0eefa4fcedf06216c5903361f9a4fbe7b6cf2d4b8eafc1da28d419ec",
			"width": 720,
			"height": 720,
		},
		{
			"segments": ["AmazingFeature_time", "image", "num1.png"],
			"size": 3723,
			"sha256":
				"fb11a0ebb2be7fb48c5034fa6208e95698d7f65f2da5f40eb0b3eec76c9f69f1",
			"width": 505,
			"height": 63,
		},
	],
	"shaders": [
		{
			"segments": [
				"softLight",
				"Library",
				"ShaderData",
				"d8febd9541db7451a93757891b091ade",
				"shaderGLES",
				"e223ea3e98753bda270a6d9ee690a77f.frag",
			],
			"size": 2062,
			"sha256":
				"1128e0ff230a59b1e0a3c819154d08b8810928b4a485a9a26168d3e9457845f4",
		},
		{
			"segments": [
				"softLight",
				"Library",
				"ShaderData",
				"ea50bb2cf0a45aa124ff16349310d30e",
				"shaderGLES",
				"d6b58c30350914e1c381de30fcdc8562.frag",
			],
			"size": 1701,
			"sha256":
				"6ee2dcf86ffbc216450ca28a7c051be19e43482eac6ae088f3380037318cacff",
		},
		{
			"segments": [
				"softLight",
				"Library",
				"ShaderData",
				"9c941e47b422a909f887f62a392fa813",
				"shaderGLES",
				"00eea674ca45a686e6da0934fcc2d9bc.frag",
			],
			"size": 7694,
			"sha256":
				"5bf72512a4bd671afbd94e369ad4493c5a0df4b5cad6f6295559273da3692a0b",
		},
		{
			"segments": [
				"AmazingFeature_Skin",
				"Library",
				"ShaderData",
				"1932fdd8d17f6122b9636aed9aa6e1ef",
				"shaderGLES",
				"663d9c111fa2085c7aeab95838e3b5b3.frag",
			],
			"size": 1081,
			"sha256":
				"39781dc1004222c34618229e408081e87afcb8751c5a274acec6d0ac2e21580f",
		},
		{
			"segments": [
				"oilPaintingTexture",
				"Library",
				"ShaderData",
				"3d42c05d3f6a4deb0b4080ae5c17fbb8",
				"shaderGLES",
				"fe286f37fe36f34756dc99f8410855f7.frag",
			],
			"size": 337,
			"sha256":
				"2b047be97c65ace28b91ac1fed6c8e2fee10d32a17bd83c56a1c50445284a80e",
		},
		{
			"segments": [
				"AmazingFeature_noise",
				"Library",
				"ShaderData",
				"5585035411643ba9911d66ad6bba3ac5",
				"shaderGLES",
				"173ddc124df629ddfe3b5d0162175c50.frag",
			],
			"size": 7352,
			"sha256":
				"93f4cc4722728780d44743d19c7edab369db821148d931e0e7c9a6a470d7f2a1",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"7a46df6fb978fd1dbc214e8d1980610b",
				"shaderGLES",
				"e3832fb4f20d999b7164c84993d6b3f8.frag",
			],
			"size": 14812,
			"sha256":
				"60f929d415282e5e961057a7b7620004128a30fd0ff0335d9b424d200bf0f7bf",
		},
		{
			"segments": [
				"AmazingFeature_blur",
				"Library",
				"ShaderData",
				"09201b3507305e29c8c3dbaa0377c9ab",
				"shaderGLES",
				"3045657852ad013161c4cee861fcea80.frag",
			],
			"size": 756,
			"sha256":
				"bf6c12feccc810e3fdca05a2fbd34af3fe5e921692e94c5517e815f7d01825b0",
		},
		{
			"segments": [
				"AmazingFeature_time",
				"Library",
				"ShaderData",
				"8593239197e9dd24c4e3abbf89396a77",
				"shaderGLES",
				"d9c6bb44c5c6fef939d550c680a35c9e.frag",
			],
			"size": 1347,
			"sha256":
				"f0bd496f665622c0ed8fb8f33c2661acd20605938efdf8cbbe8c6bd28fb740ff",
		},
	],
	"controller": {
		"segments": ["AmazingFeature_time", "main.scene"],
		"size": 3178,
		"sha256":
			"b4697bb06a830a4dcf356625eb80ec269c9c2c58d76aa589e8e3a46e230ce4dd",
	},
} as const;
