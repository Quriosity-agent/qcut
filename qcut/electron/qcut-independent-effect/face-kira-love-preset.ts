import type { MaskProfile } from "./face-mask.js";
export const KIRA_LOVE: MaskProfile = {
	"family": "face-prop",
	"kind": "face-mask",
	"effectId": "7399494818101087540",
	"name": "热恋",
	"resourceId": "7195020880018149944",
	"packageHash": "870ca226983dc9ab90f64d8d11844457",
	"category": "15502",
	"vip": true,
	"defaultDurationMs": 3000,
	"requiresMatte": false,
	"slider": "effects_adjust_size",
	"defaultValue": 0.45,
	"secondarySlider": "effects_adjust_number",
	"secondaryDefault": 0.45,
	"extraControls": [
		{
			"key": "effects_adjust_rotate",
			"defaultValue": 0.06,
		},
		{
			"key": "effects_adjust_blur",
			"defaultValue": 0.2,
		},
		{
			"key": "effects_adjust_range",
			"defaultValue": 0.55,
		},
		{
			"key": "effects_adjust_sharpen",
			"defaultValue": 0.75,
		},
		{
			"key": "effects_adjust_filter",
			"defaultValue": 0.8,
		},
	],
	"layout": "kira-love",
	"mesh": {
		"segments": ["AmazingFeature", "mesh", "mask_faceuv22994_mesh.mesh"],
		"size": 45481,
		"sha256":
			"050dd90ca53a90bb538ffcb56eb1d08564728881c3ef83202436fe2eefb298fa",
	},
	"scripts": [
		{
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 6001,
			"sha256":
				"672baab8d25072045088561ff8bb63feb5ef32e32b7e9f1cf179ee21a79228fe",
		},
		{
			"segments": ["AmazingFeature_light", "lua", "SeekModeScript.lua"],
			"size": 3330,
			"sha256":
				"28925529a746dc70e27b0e54b252c63d26400610b5d7812270d88818278bd0cf",
		},
		{
			"segments": ["AmazingFeature_kira", "lua", "SeekModeScript.lua"],
			"size": 9523,
			"sha256":
				"0449016d68f7ec03d0b482e8e13f0d4cdff22471bc13869f441012b9e118712b",
		},
		{
			"segments": ["AmazingFeature_lowq", "lua", "SeekModeScript.lua"],
			"size": 4507,
			"sha256":
				"86f72a50269a5f1a7334009368fcbdcff9ac492f222ae1a5650117d793dda419",
		},
	],
	"shaders": [
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"367e69f070272806a5733fe2764b7809",
				"shaderGLES",
				"5d8d6f8a9b5988f8a167309486d8cf0a.frag",
			],
			"size": 1149,
			"sha256":
				"831b1c582dd2d384c6719402f377bdc434b574f529f4d23a30ac3120513ca348",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"3b47212d1bc59cd4774641c802b54fda",
				"shaderGLES",
				"0fbaf1f4314d63c66399a8a0737ea9b1.frag",
			],
			"size": 1758,
			"sha256":
				"7d33f012ebabc517f949a54673efda7308206422d764063ed042356807eef698",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"3f409cc6f1a8fc3347647aa4b6b15917",
				"shaderGLES",
				"cd56e1bc37f4fc60522f41514be9fd87.frag",
			],
			"size": 1685,
			"sha256":
				"5a17b51f10b00fac692ce8ee1e17f71473b93e057ea8c86e4f6294121fe6a711",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"5317466207c188ba8c5cbd17722d1875",
				"shaderGLES",
				"69cb85cc239913524c6024cb01c455be.frag",
			],
			"size": 811,
			"sha256":
				"e4375aa408c8675e98c1c9b50188a86b23a8d792191cbc1832dad139c71da338",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"6f9ea48ccecbd366472d82c3ded30bae",
				"shaderGLES",
				"7e64c68ecae509fad9d9cfdd771ab599.frag",
			],
			"size": 1172,
			"sha256":
				"2d5db7520ce8c525f8ddd120d9a6ad823c535857ab40e7ed0497ec73b0d728f6",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"89ff7df47b725fb14d76fb6dd3a09bbf",
				"shaderGLES",
				"9e19ad718bd8361573a4007de4bf77fc.frag",
			],
			"size": 1029,
			"sha256":
				"c552f9651252c16df79522f778956bbcdec2d6da2a1187c5aab21e77376f77ed",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"b1fea79331a99a0ecf5818eb14676f78",
				"shaderGLES",
				"87d2de2364da30340d92b893e855388f.frag",
			],
			"size": 2417,
			"sha256":
				"5fe73caad0bb7da82c22a5e932590d60be3411fcaa5a5bbc18ff2c2c304fd681",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"c0bd94174f8bad1906773a885f0b9964",
				"shaderGLES",
				"9c43056305008eee732710a63d139a22.frag",
			],
			"size": 968,
			"sha256":
				"fc7305201247ae45173f981445b0dcf16b89c2eb6f6495174d26a9d10010f858",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"c24aca830bde7348d57d63a25d95037c",
				"shaderGLES",
				"b485413bab00edb3d39bc7ebc8b0cdfa.frag",
			],
			"size": 1065,
			"sha256":
				"50bd90a7846d689bad33e68f5d51fb39bdcee5c997c12808f227739c50545c41",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"ecdfd88f9a3ca4608fa2a4559919be8c",
				"shaderGLES",
				"c2f1c1b9a629ae8fb663c087c50e02c0.frag",
			],
			"size": 2320,
			"sha256":
				"c681a02b604bb0c2aae089c3363af6b3363097cbef5f54d3d32e6d09acd9c6cf",
		},
		{
			"segments": [
				"AmazingFeature_kira",
				"Library",
				"ShaderData",
				"3ad5f94b22191078765e437324f0295e",
				"shaderGLES",
				"e66827f6db51d581f0b3ec443074dea5.frag",
			],
			"size": 4303,
			"sha256":
				"c2ab3610b249d155d5a899b0387f6435005571a20ea13b0123928a0dec3a934d",
		},
		{
			"segments": [
				"AmazingFeature_kira",
				"Library",
				"ShaderData",
				"be9a76be279e503f961a1c99b1904f7d",
				"shaderGLES",
				"254249ebc0e4cd0572d18bbef4ed7b63.frag",
			],
			"size": 865,
			"sha256":
				"6b0b174ab2dbbf7872bc5fd11a2cc8e5eaf9d3b2efba9b509eb2ed06ce19a118",
		},
		{
			"segments": [
				"AmazingFeature_light",
				"Library",
				"ShaderData",
				"17b8b13052cc04940ec0ae21c03372db",
				"shaderGLES",
				"496d16ba06e0651f4144948565dd4b9f.frag",
			],
			"size": 6921,
			"sha256":
				"429d1240a6f545af1a68d6e93ecb38686417d30a1dbdb4cf1a4d13643cf7b0aa",
		},
		{
			"segments": [
				"AmazingFeature_lowq",
				"Library",
				"ShaderData",
				"044d43f347d2ef0ac07c46a4a5b0c5e1",
				"shaderGLES",
				"3f0f483859571d785d94878b91b11087.frag",
			],
			"size": 1661,
			"sha256":
				"a4f5d5900779819faea2ff336bf43f4dc7f59d8c3b67827d17c95d5ef55cfe1d",
		},
		{
			"segments": [
				"AmazingFeature_lowq",
				"Library",
				"ShaderData",
				"05687d5f17bbdc0f4b335d50a935bbfc",
				"shaderGLES",
				"8e973f317b04ac19a018a44b9499a128.frag",
			],
			"size": 2065,
			"sha256":
				"a5f388c92d2ea12f7e09ae4f306bb810763afe00807f46aef3210a5fc9a195e7",
		},
		{
			"segments": [
				"AmazingFeature_lowq",
				"Library",
				"ShaderData",
				"4c5a4c5ebc8cd010fbb03260a14626b4",
				"shaderGLES",
				"391b8ef79ba6fca32ecacc9d1224b96a.frag",
			],
			"size": 2151,
			"sha256":
				"fcfc42af7b497c835264914203d45a234f4d6a1bd9a3521342a55ff753860e94",
		},
		{
			"segments": [
				"AmazingFeature_lowq",
				"Library",
				"ShaderData",
				"c35772de36f9f3e1032c9c5f972ddb55",
				"shaderGLES",
				"59f5d6162d21a7b3d420aeb2905a412f.frag",
			],
			"size": 1723,
			"sha256":
				"1246893f30d08c3c7cccb084b8b05163e8812d39ecf9974471e99e8d076227e6",
		},
		{
			"segments": [
				"AmazingFeature_kira",
				"Library",
				"ShaderData",
				"3ad5f94b22191078765e437324f0295e",
				"shaderGLES",
				"e66827f6db51d581f0b3ec443074dea5.vert",
			],
			"size": 2926,
			"sha256":
				"841df564995b0765c2d1cb2467d0eb5d84868948cf345983cb8df5e111dd0d40",
		},
	],
	"images": [
		{
			"segments": ["AmazingFeature", "image", "mask.png"],
			"size": 759,
			"sha256":
				"de3024e473285fa646c59ecc1ef9eb55fbc87e1694e566b4890fba4b3bc88de8",
			"width": 50,
			"height": 50,
		},
		{
			"segments": ["AmazingFeature", "texture", "filter2.png"],
			"size": 137223,
			"sha256":
				"b56f22f070605485ce5ce50dd485e272b32b8ef44e84c60dd59ba342b9d3f610",
			"width": 512,
			"height": 512,
		},
		{
			"segments": ["AmazingFeature_kira", "image", "mask.png"],
			"size": 10258,
			"sha256":
				"199701a1d90a18a920047f39b80055e3e32c288404be1f9489c335ef8143dde3",
			"width": 300,
			"height": 300,
		},
		{
			"segments": ["AmazingFeature_kira", "image", "kira1.png"],
			"size": 4107,
			"sha256":
				"b4746050e9b53d3891aba720497576b650cf85669cb03a5b4ad185bd52e7274c",
			"width": 400,
			"height": 400,
		},
		{
			"segments": ["AmazingFeature_kira", "image", "kira2.png"],
			"size": 10254,
			"sha256":
				"911cc7ef00f9e8b8a07797b7e0d6e512a821bb6dd0830e01300079e7009b4e9b",
			"width": 400,
			"height": 400,
		},
		{
			"segments": ["AmazingFeature_kira", "image", "kira3.png"],
			"size": 10248,
			"sha256":
				"db34658167c417e86fd564d890d8389be18a45967492527cb73031db12f51742",
			"width": 400,
			"height": 400,
		},
		{
			"segments": ["AmazingFeature_kira", "image", "T_Random128x64.png"],
			"size": 9166,
			"sha256":
				"8c99af2e8a634df39abb1b4ee48099b22c6e2e486aae2527e2a5934b7a13f025",
			"width": 128,
			"height": 64,
		},
		{
			"segments": ["AmazingFeature_light", "image", "light.png"],
			"size": 25175,
			"sha256":
				"5ffd4d21d839ad1852214c0d71ef12a4f3a25726dde4c11d3d668288172c7476",
			"width": 1080,
			"height": 1080,
		},
	],
	"streams": [],
};
