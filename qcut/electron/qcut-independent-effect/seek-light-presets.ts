export const SEEK_LIGHT_PRESETS = [
	{
		"family": "seek",
		"kind": "uneasy",
		"effectId": "7399492307516525839",
		"name": "不对劲",
		"resourceId": "6940134524642660895",
		"packageHash": "a0171165331d9ae4d83801ada378246c",
		"category": "27966",
		"vip": false,
		"slider": "",
		"defaultValue": 0,
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/bc4f376af3ec19f335548b74c8b650f1/shaderGLES/afcc386509a126db427b140b5dc1d16a.frag",
			"size": 366,
			"sha256":
				"9cc9ed6fe37b3af72ed2860461aad529cf8e9544b932bb4d98c05f52d249e1f8",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/08a1294e544b2f75adf33f06a2f9dfc0/shaderGLES/d72b69c939e65be2b59404b1178d3236.frag",
				"size": 1301,
				"sha256":
					"ca7396fca71e8cfabf9e36de75bd78f0d222f8d5bb41054dfdd14e4d10f7cee8",
			},
		],
		"textures": [
			{
				"name": "inputImageTexture2",
				"width": 512,
				"height": 512,
				"file": "AmazingFeature/image/filter.png",
				"size": 160882,
				"sha256":
					"c85bb11a4dd81b156904ef75cc4402eb841d01d9d5616acc2fb53278fcac4093",
			},
		],
	},
	{
		"family": "seek",
		"kind": "angel-rays",
		"effectId": "7399491788832083200",
		"name": "天使光",
		"resourceId": "6721949326022545928",
		"packageHash": "a12b7c3040985a31f5d95e78f961262a",
		"category": "39547",
		"vip": false,
		"slider": "effects_adjust_intensity",
		"defaultValue": 1,
		"fragment": {
			"file":
				"amazingfeature/Library/ShaderData/2056a9378b6c4d1295cf63f46ec1e859/shaderGLES/1bff164935e80da7bd931563ffc855bd.frag",
			"size": 11233,
			"sha256":
				"7f069736772354db976f75898ce5e0aa052ca16aa315eada0deae3316cacb681",
		},
		"stages": [
			{
				"file":
					"amazingfeature/Library/ShaderData/40ffd58185291d7c08ab2d479b3c002a/shaderGLES/d666c76314a47d268fbec05cc079e24b.frag",
				"size": 3790,
				"sha256":
					"5bc9b22b209da924f5dd8907e2415f16b443e760b10f92d93ae27cd440de162e",
			},
		],
		"textures": [
			{
				"name": "blendTexture",
				"width": 300,
				"height": 300,
				"file": "amazingfeature/image/clipname1_000.png",
				"size": 1098,
				"sha256":
					"f90344dc5a2ede1160153e9ecd0e8c635d6ea4d75396001eda5d6193367dbcc4",
			},
		],
	},
	{
		"family": "seek",
		"kind": "mermaid",
		"effectId": "7399494127672446223",
		"name": "人鱼滤镜",
		"resourceId": "6766876614862049795",
		"packageHash": "53d26ff56acd7906b45455112e44daf0",
		"category": "7730",
		"vip": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_horizontal_chromatic",
		"secondaryDefault": 0.75,
		"extraControls": [
			{
				"key": "effects_adjust_vertical_chromatic",
				"defaultValue": 0.75,
			},
			{
				"key": "effects_adjust_range",
				"defaultValue": 1,
			},
		],
		"fragment": {
			"file":
				"amazingfeature/Library/ShaderData/9ca58ac4b8e9d6232079fd955f249fd3/shaderGLES/410970ba2ee09f4122429da808afe9cb.frag",
			"size": 735,
			"sha256":
				"c23cf98e9c642c93e4d48744f72eee3c5a80b4a62a14ba7c1216aa1ce73df404",
		},
		"stages": [
			{
				"file":
					"amazingfeature/Library/ShaderData/4289419101fbbacef0685444ac060dec/shaderGLES/dbe15b11bdc8e8740f3e0d74137af3ff.frag",
				"size": 968,
				"sha256":
					"2d70c41da8ca36c227825a94a5a682aa7b31c00d1f6b7a7c14952068fc486b7b",
			},
			{
				"file":
					"amazingfeature/Library/ShaderData/ddd48e4500fdc8d61793da13307a050e/shaderGLES/8f1cf6fdb5e311da862041598ded7aab.frag",
				"size": 1649,
				"sha256":
					"fdbf75fafb400df9bb4dd0b84a87009762d1b2409c382975e22a3756df40488f",
			},
		],
		"textures": [],
		"animation": {
			"file": "amazingfeature/lua/SeekModeScript.lua",
			"size": 8722,
			"sha256":
				"69914484111229ebc0a37bb01a19befad9313faa7bb45168c84ad7725289c82c",
		},
	},
	{
		"family": "seek",
		"kind": "chromatic-open",
		"effectId": "7399492211714362624",
		"name": "色差开幕",
		"resourceId": "6868546720783929870",
		"packageHash": "5d9c4bc36a2786f99ec94d586fc8571e",
		"category": "7728",
		"vip": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_vertical_chromatic",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_horizontal_chromatic",
				"defaultValue": 0.67,
			},
			{
				"key": "effects_adjust_texture",
				"defaultValue": 1,
			},
			{
				"key": "effects_adjust_distortion",
				"defaultValue": 1,
			},
		],
		"fragment": {
			"file":
				"AmazingFeature/Library/ShaderData/16b838206ba672438eac9cf833226630/shaderGLES/74fb10f0ca765a83d15ccbbfcfaa95ce.frag",
			"size": 3799,
			"sha256":
				"3464febea0495574f2bb2730c5ddc50c17a18382b088195361f87d29a29d0b96",
		},
		"stages": [
			{
				"file":
					"AmazingFeature/Library/ShaderData/53602545dc4c72db88de9c7d69e28fca/shaderGLES/86ab89d270070359455dc167475b12de.frag",
				"size": 9967,
				"sha256":
					"cc685e62eb4a980c36141d8a3ebe0f97a71c09bfed97ea30c6d4ec63a0355776",
			},
			{
				"file":
					"AmazingFeature/Library/ShaderData/10cb2066e4e27816319373ff4f176faf/shaderGLES/4bb973a4a18049a7fd77b7e03c0c35f2.frag",
				"size": 1433,
				"sha256":
					"49d05e88a9597527d90da5e4a7052dcb979d9804898a12f4a5292a24dbe16188",
			},
		],
		"textures": [
			{
				"name": "inputImageTexture2",
				"width": 725,
				"height": 1279,
				"file": "AmazingFeature/image/line.png",
				"size": 44907,
				"sha256":
					"78abc8efb2f7a41cc272ebe315a0c4de49d1aeffdb8cb5295ab8f64c0fcf1f6e",
			},
			{
				"name": "flowMap",
				"width": 256,
				"height": 256,
				"file": "AmazingFeature/image/flowmap.png",
				"size": 63549,
				"sha256":
					"47ac386e2607d95c370259652a8a95f4b3ed9932cf66cb5fa06920128ed502b5",
			},
		],
	},
] as const;
export type SeekLightKind = (typeof SEEK_LIGHT_PRESETS)[number]["kind"];
