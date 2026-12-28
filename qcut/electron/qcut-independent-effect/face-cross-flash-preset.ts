import type { MaskProfile } from "./face-mask.js";
export const CROSS_FLASH: MaskProfile = {
	"family": "face-prop",
	"kind": "face-mask",
	"effectId": "7399492582201445667",
	"name": "十字爆闪",
	"resourceId": "7291868496558821915",
	"packageHash": "a466bff530c6337c525c631af1c06e6f",
	"category": "5913750",
	"vip": true,
	"defaultDurationMs": 3000,
	"requiresMatte": true,
	"slider": "effects_adjust_intensity",
	"defaultValue": 0.33,
	"secondarySlider": "effects_adjust_range",
	"secondaryDefault": 0.33,
	"extraControls": [
		{
			"key": "effects_adjust_luminance",
			"defaultValue": 0.33,
		},
		{
			"key": "effects_adjust_size",
			"defaultValue": 0.33,
		},
	],
	"layout": "cross-flash",
	"mesh": {
		"segments": ["AmazingFeature", "mesh", "mask_faceuv22994_mesh.mesh"],
		"size": 45481,
		"sha256":
			"2481ca6346b9f2a091107bffdd3831aef074a4cfacf89b664eb94f6458c12874",
	},
	"scripts": [
		{
			"segments": ["AmazingFeature", "lua", "AEData.lua"],
			"size": 16652,
			"sha256":
				"ef49060817efbb0ab48d6671a977c39ea57e0ceae6f2ceee0224f83b592909fa",
		},
		{
			"segments": ["AmazingFeature_Kira", "lua", "AEData.lua"],
			"size": 1603,
			"sha256":
				"0166a4899a213260802f3aaf8e09353035db29877b93eabfd20dad70f31fdf7f",
		},
		{
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 5005,
			"sha256":
				"93a68fc7354e67cc41d84e3ef50ca92213ba936616cc05db160daf7a87a9aa65",
		},
		{
			"segments": ["AmazingFeature_Kira", "lua", "SeekModeScript.lua"],
			"size": 6368,
			"sha256":
				"5ab5df5fce8fa1078e8b13bea5b9f490a3118aa1d1a25afb6827f784a489f936",
		},
	],
	"shaders": [
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"c68d9e5f6f49837a2ff610747b7dad25",
				"shaderGLES",
				"461cf635f43ac2c7488d382d93edceeb.frag",
			],
			"size": 318,
			"sha256":
				"9b2786c85f2ae3c6953f873d0e079ca4c960a55dadef2fa4670c951d4f09b719",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"7d293e03aa0135092e03965e72a4cddf",
				"shaderGLES",
				"7280ef9694679ffba81903e76c9b22b5.frag",
			],
			"size": 1793,
			"sha256":
				"a51438f04523a07c1d4aec9352156831df4d1b4257bde60498368f0fd2494e5c",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"09fd6f23c899c24631dce58cc929b54f",
				"shaderGLES",
				"dcd4fedddd757c1432b2fc05491cf820.frag",
			],
			"size": 1703,
			"sha256":
				"005af20af0c88f9b96dc01eba82066cd391ac583d7cc5617b217ac9a139c3611",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"903e146d2001c8370557f86f00c1ed90",
				"shaderGLES",
				"5c51c6c733476fe89e09c8d67767e38e.frag",
			],
			"size": 1979,
			"sha256":
				"213f9d93bf666e6c4264a79f5896595c43f19aa16e46385ea3ce3375c642cc25",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"01ab5558225183bbe87e7482fb445411",
				"shaderGLES",
				"ab95d090c013c4163d18c70406c79895.frag",
			],
			"size": 297,
			"sha256":
				"4d5d4ca078dba86d422f280c7a54bc6dfed9a207d129ff901bb1179a65741ed1",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"d2076a4642e527ced6ef3c463610f08e",
				"shaderGLES",
				"07985570d990a84ed9cf56ff2b2cade6.frag",
			],
			"size": 1339,
			"sha256":
				"d31e2638cc3595c95d0a8e69aea2afbdf69b21a5aee9d7d00982f58c0bf4f3ea",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"898c6abe131882c0c9fb2ce4e5d3e922",
				"shaderGLES",
				"a9ff6b72d1aecc21766c930273b06c33.frag",
			],
			"size": 1144,
			"sha256":
				"2f2980455e5c4f03fbaf25307d5fa35be10c2f98e13bb3b0caae9a262e1827bd",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"e477a1eee8324948437bb6521f574402",
				"shaderGLES",
				"7ec553c5a745f025ab35e48fa36a8c7b.frag",
			],
			"size": 2470,
			"sha256":
				"57c0d6a09d8bd5b6d542b8553770ffad722a5b7fe23a1dea384fa31e457b72fb",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"0913c9f487ee91448794a878d89a85a5",
				"shaderGLES",
				"ea5e5f7f9e05e2e6886944add7dfbdb6.frag",
			],
			"size": 2449,
			"sha256":
				"ca83241b80626d83f5f039e03a09e0dafd7e41dd7cbc1445c9258ea53fec55f8",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"95fabecb2f9a7992ae288db4394cb631",
				"shaderGLES",
				"f432bc77b4da7277ac5aa628b42a9fbc.frag",
			],
			"size": 2470,
			"sha256":
				"d3147382b69fcdcbe02b165b2e42988a37bc2793df82cfd26e1c015b1fb64cc8",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"bc757f69521770746b851c76050d7cba",
				"shaderGLES",
				"5dbd8ffb018900a62abcaba0392d2988.frag",
			],
			"size": 2449,
			"sha256":
				"897e98b5d4709400a8fcdbc9178947d961fb57b3de69913d6b9f55fc33134fa3",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"5be69c302b6e4a8ffed5fddc035d1574",
				"shaderGLES",
				"f75a09bcb4627d719ba0297c1e57f241.frag",
			],
			"size": 2822,
			"sha256":
				"df32bbd9734bfff0081ae3d55d3ae81c70a830e081d8b5d996b9a4e8f0a9dfd5",
		},
		{
			"segments": [
				"AmazingFeature_Kira",
				"Library",
				"ShaderData",
				"e7e80119a8b698052bd70e08bb86e043",
				"shaderGLES",
				"a26dae56f35cf038f25a94ff3437c17d.frag",
			],
			"size": 8891,
			"sha256":
				"e1be14f3f2809611a62a15f56a2508d54cf60ba232bf98192b73e8c0e9cd6e3e",
		},
		{
			"segments": [
				"AmazingFeature_Kira",
				"Library",
				"ShaderData",
				"6aacd0aadaa32c66be09e1b77367ca2d",
				"shaderGLES",
				"90003384b960791375df9d254824f071.frag",
			],
			"size": 1222,
			"sha256":
				"a8a77bc0fd369a4b053a36503ba2d62966b882bd037d8960c8ede1e258b8fdee",
		},
		{
			"segments": [
				"AmazingFeature_Kira",
				"Library",
				"ShaderData",
				"92bf695b1d77b2e84edd4090578e92ce",
				"shaderGLES",
				"9ececfcdc07af27a09425c9e30364b66.frag",
			],
			"size": 1222,
			"sha256":
				"d1a05b9b2234b77ff64f227ef09f6dfa43718172f7de8b426e90b57fa235ebad",
		},
		{
			"segments": [
				"AmazingFeature_Kira",
				"Library",
				"ShaderData",
				"1ad2e7dc559e9b76f21788f8854946af",
				"shaderGLES",
				"f551050afd7a846d489f16d82291ef21.frag",
			],
			"size": 4180,
			"sha256":
				"5a932d73c6cf6d407ab71aa1efd68ca6a3a9f64ff0e433a99cd59974a8caf231",
		},
	],
	"images": [
		{
			"segments": ["AmazingFeature", "image", "BlackFace.png"],
			"size": 8810,
			"sha256":
				"3b9984634b7ae55fce01471a726c4f349d19f87d880215079919075c33a905af",
			"width": 200,
			"height": 200,
		},
		{
			"segments": ["AmazingFeature", "image", "filter.png"],
			"size": 2337,
			"sha256":
				"a90d1039f71226d5f3333a2748574bba9e43241a339da1c7b8edf111d4118f65",
			"width": 512,
			"height": 512,
		},
		{
			"segments": ["AmazingFeature_Kira", "image", "warmColor.png"],
			"size": 381403,
			"sha256":
				"f32372de3b4ffd967ee656da94e6994201a304b6210774fc7b14feb6afd98826",
			"width": 564,
			"height": 564,
		},
		{
			"segments": ["AmazingFeature_Kira", "image", "coldCol.png"],
			"size": 279838,
			"sha256":
				"64e32622f33e6c1f3ebe9cb1ac393bd221fcdbefa04f1765e0eb7e3f8e78671f",
			"width": 564,
			"height": 564,
		},
		{
			"segments": ["AmazingFeature_Kira", "image", "filter_bg.png"],
			"size": 313916,
			"sha256":
				"94cd5f512ce01ddeca1d0ebae0f185987b4df2eaf299209b784d499e78266dc0",
			"width": 512,
			"height": 512,
		},
		{
			"segments": ["AmazingFeature_Kira", "image", "filter_skin.png"],
			"size": 257616,
			"sha256":
				"045b1230504143c7790795c861456ed6ac2a997a5a4ad64b3a406c298bdc89ff",
			"width": 512,
			"height": 512,
		},
	],
	"streams": [],
};
