import type { MaskProfile } from "./face-mask.js";
export const NEON_SIGNAL: MaskProfile = {
	"family": "face-prop",
	"kind": "face-mask",
	"effectId": "7399493945056644367",
	"name": "复古紫调",
	"resourceId": "7273707462107075130",
	"packageHash": "004f4162edf433960c2e8b1ca778e58f",
	"category": "39264",
	"vip": true,
	"defaultDurationMs": 3000,
	"requiresMatte": false,
	"slider": "effects_adjust_texture",
	"defaultValue": 1,
	"secondarySlider": "effects_adjust_luminance",
	"secondaryDefault": 0.34,
	"extraControls": [
		{
			"key": "effects_adjust_sharpen",
			"defaultValue": 0.38,
		},
		{
			"key": "effects_adjust_intensity",
			"defaultValue": 0.26,
		},
		{
			"key": "effects_adjust_filter",
			"defaultValue": 0.56,
		},
	],
	"layout": "neon-signal",
	"mesh": {
		"segments": ["AmazingFeature", "mesh", "mask_faceuv22994_mesh.mesh"],
		"size": 45481,
		"sha256":
			"826fbc42256694285e95b476175d249a79629eec019bdc37da00a2b59d1a44ac",
	},
	"scripts": [
		{
			"segments": ["AmazingFeature", "lua", "AEData.lua"],
			"size": 1231,
			"sha256":
				"a4f04e2177726870ffd8bb7cef1601e04bb0da18706f3d19872bf229c96001e8",
		},
		{
			"segments": ["AmazingFeature", "lua", "AETools.lua"],
			"size": 3108,
			"sha256":
				"eea11496b04a04f959e50eb0108bf0ab2394bb4255f7c4f8c1936789d3e67fb4",
		},
		{
			"segments": ["AmazingFeature", "lua", "SeekModeScript.lua"],
			"size": 8078,
			"sha256":
				"b7f1764f1edae8cb870b404ec166680cb7b83940dfec8a157afae86f60b9bcb2",
		},
		{
			"segments": [
				"AmazingFeature",
				"effects",
				"GaussianBlur",
				"lua",
				"GaussianBlurLayerScript.lua",
			],
			"size": 2227,
			"sha256":
				"09d628feca3d79e03b302eb608724f14fd638a3bcc473edc22070fc1e2a32d0e",
		},
		{
			"segments": [
				"AmazingFeature",
				"effects",
				"Glow",
				"lua",
				"AdjustGlow.lua",
			],
			"size": 15344,
			"sha256":
				"1865efd63ccdda93c2caa19a7f659a65b6a1c07dfa47542b73932581a0bd0b06",
		},
		{
			"segments": [
				"AmazingFeature",
				"effects",
				"blend_mode",
				"lua",
				"BlendModeScript.lua",
			],
			"size": 1359,
			"sha256":
				"87c9b99cf9a9ad7739b6b308b2b3b9848c859fdc8eae3cd8a6a8a86c4a505710",
		},
		{
			"segments": [
				"AmazingFeature",
				"effects",
				"find_edge",
				"lua",
				"FindEdgeScript.lua",
			],
			"size": 2280,
			"sha256":
				"707133d4427b1429b0ebb484ed19b247c26f764f284fb4d2426d9151f6cd6d5a",
		},
		{
			"segments": [
				"AmazingFeature",
				"effects",
				"lumi_glitch_signal",
				"lua",
				"LumiGlitchSignalScript.lua",
			],
			"size": 3368,
			"sha256":
				"915bddc3e800adb01615e57c6570d5f17e375c1f532ee67fb018e4c77c338d21",
		},
		{
			"segments": [
				"AmazingFeature",
				"effects",
				"strong_sharpen",
				"lua",
				"SharpenScript.lua",
			],
			"size": 1801,
			"sha256":
				"705ec0489289f862901dcc174e9b90521c403d14dc012f614135fb887f280ba4",
		},
	],
	"shaders": [
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"05e4c14faf089b663647010ac0b4bd11",
				"shaderGLES",
				"ece193a311f58def2c76e9edb1a1795e.frag",
			],
			"size": 1061,
			"sha256":
				"b2b636e2491ceed326be8cf5a799580662bbe50c07259b93dd934c27f7da9472",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"18ad8f90299f125e7251cb58e527ea4c",
				"shaderGLES",
				"eaf7e7b98b0b4fef11b2cc8ee31aec06.frag",
			],
			"size": 2611,
			"sha256":
				"7c962d3b925cca8ef6fd4f7339861036a78e0167da24ab952372cb292e2ecb9e",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"1b18247f3e03c616520f337c46cb31f9",
				"shaderGLES",
				"24ae5d27c3bd4538765a82c384b61de4.frag",
			],
			"size": 5647,
			"sha256":
				"e787a93619dbbeb1b6cc3bebc6655c56d9abdf055fd480c5f51716a58c0113b3",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"23d5cc2919d52ff5f82a544e5dd66e0c",
				"shaderGLES",
				"ea6d4d8fbf58c2157746a1d1203697d6.frag",
			],
			"size": 2825,
			"sha256":
				"edd7ef8a81c31a73902ef8fee02fa8965342b794212a9c9be3f07123697db983",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"328beb34d239d690ce9aa8100683f72e",
				"shaderGLES",
				"11273d90d0aa86a51ae79ec3e06d07c5.frag",
			],
			"size": 2790,
			"sha256":
				"1d6c697c715e68f3dbe041172e82601f98b2a3025400bad87e1176aaf5c14277",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"3c0e6ea656c24b9717283de99c3198ca",
				"shaderGLES",
				"8f28b02e7dea92819a00de33283bc5d2.frag",
			],
			"size": 417,
			"sha256":
				"9085c2a31eb0c3bc320baf5b535f4ffc67041b8a893b262b3bcd238eaba3ee9a",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"553f21accb6aefe04abe7d986dbb5f6d",
				"shaderGLES",
				"ff47ca079f2fa6d62f3c0ea77ac6426d.frag",
			],
			"size": 2632,
			"sha256":
				"063109fb2e76969aadbc13f855b8faf8e20d603f3cfaa3845061ba00ed266b0b",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"5af4e94fe5edbbf9f85b39ed496226e0",
				"shaderGLES",
				"e865e9f3d326c16e252551c2ec51cd29.frag",
			],
			"size": 2566,
			"sha256":
				"0dd4997de17e1424d9ae7b537d20997bf380e52212c68f4dd625b8c041257261",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"5d7ab88320ebb367ddca4f1ca2551ce5",
				"shaderGLES",
				"155948639ee12f62dd223448f137b9e7.frag",
			],
			"size": 1815,
			"sha256":
				"d5d86743f21822b0173801e0d7d7cb883f78d6b01f089644878ffea12c451763",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"7b8b8d1e5859d1035871834223791213",
				"shaderGLES",
				"eb016074642a55c01f639872ec9cd7f0.frag",
			],
			"size": 1429,
			"sha256":
				"d2ec6ad4cee9ccc11e396c16e5b3d9aee32e976078c8fa6a499d734d3ba09b44",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"887613b00606734d9b81e3efed9a4286",
				"shaderGLES",
				"d70eab86b44aeb898d1f5e9eb373bdc2.frag",
			],
			"size": 5281,
			"sha256":
				"890c2d418fe670805b6a9212344ba30ee410d7f414c105a736ee9c32d9ee0827",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"8a96f81aa6940094aa2a5a79e6230e9e",
				"shaderGLES",
				"d39420c06e79b84972e53389b2542add.frag",
			],
			"size": 2126,
			"sha256":
				"640b47ab83f67ce75e5afada0ca9daa93922b3686779ba7e48d8aa69dd0a0ad5",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"8eeb8a746056a18e35a010e37d895652",
				"shaderGLES",
				"7b08924954c3a50cf4926a3f952765af.frag",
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
				"91e0d35e48e69101f7e9e7023cafb7df",
				"shaderGLES",
				"5045f614c6626da17548427d2118b406.frag",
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
				"96f5f2e9846a9c8861d635f435a47088",
				"shaderGLES",
				"b33559bb054c8261fcba24e9a03adf0d.frag",
			],
			"size": 1352,
			"sha256":
				"da2fc7965e5dd1fa43d2fae7120acb8bfacff731a72fb014944165a6009cc737",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"9b2f830c646cef8b85cc627e0f36abc3",
				"shaderGLES",
				"1267647d0edbf02a0137503dc30e8117.frag",
			],
			"size": 1938,
			"sha256":
				"cbefe4329bd972c1ccf061c1c7d7799a899ddb077cf491468fd437fc28dbed50",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"a6940ca39aa7070c86b4b7b7a341e974",
				"shaderGLES",
				"d1cd0db7a12a2c5f9043d66da9362d3e.frag",
			],
			"size": 212,
			"sha256":
				"13661c2ba0f1e6cfa7c347f8efe56bca921f068b714f0dffc5b07638406addad",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"b60965bef427a84f7c14fafe968a01b7",
				"shaderGLES",
				"9e4df407869826549536d27ccecec4fb.frag",
			],
			"size": 391,
			"sha256":
				"fb128cb15be6336a7a0f769d8aec060a3ec51d0878dc3c03285af6e2c17db5ed",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"b708df6a00a05450057e09db9ef4cd71",
				"shaderGLES",
				"37f8f47608f54527cc2b4833aca374ad.frag",
			],
			"size": 9781,
			"sha256":
				"5bbb78c91a23dffbe552e1fb4fe3c1269f45c952826b57d58a0885bd9656049d",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"bcabf83948dcc7d1b0a0fded7c71e6e6",
				"shaderGLES",
				"fc3b860ff88130bce659a5be66f6937a.frag",
			],
			"size": 913,
			"sha256":
				"008df2d80fcca70113e4239d458d8408331ffc319746e8170cc74c47fe0dd690",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"d015f6f22ba66341ed2b07af5baa782c",
				"shaderGLES",
				"e454cfeff91f18dffc38b6b683973c3e.frag",
			],
			"size": 704,
			"sha256":
				"88a16e19d8197f34cd505dcb433529f788165b44d591f4c0a18e830f5cb0953f",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"db7946826a8c42f3bd50949b10ff2452",
				"shaderGLES",
				"3c27e62c67da1e85b8e76ef101f8208f.frag",
			],
			"size": 1457,
			"sha256":
				"e481037f1ff57db1af55288d89eca1ea0a1f51d92de65e27308d178f04fb4515",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"f1dada4eb92f29ae2195dab3cffde146",
				"shaderGLES",
				"018f4a00bfd7efe57dcc5ee354057731.frag",
			],
			"size": 4978,
			"sha256":
				"76db3078dbe70da7bd5b20176e6655378bb8d39ab8309be687379f844acd4def",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"f432f0bad04bcd96cb999f679b09bbb5",
				"shaderGLES",
				"93270667e2c2f4a39376fc857e51fcff.frag",
			],
			"size": 2545,
			"sha256":
				"20dc08859363c87d1df9c22c7bc00f23fbbd63286d5864ca7400664e90517b6e",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"3c0e6ea656c24b9717283de99c3198ca",
				"shaderGLES",
				"8f28b02e7dea92819a00de33283bc5d2.vert",
			],
			"size": 480,
			"sha256":
				"91b7d12b234e5dc545f551707ea051a5c044f77e6c11c0d6da715158175fe188",
		},
		{
			"segments": [
				"AmazingFeature",
				"Library",
				"ShaderData",
				"b60965bef427a84f7c14fafe968a01b7",
				"shaderGLES",
				"9e4df407869826549536d27ccecec4fb.vert",
			],
			"size": 597,
			"sha256":
				"b0f1e884e7407d620ecddea88c1766c23d984258119ed9e7a2072615e8756696",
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
			"segments": ["AmazingFeature", "image", "chroma_lut.png"],
			"size": 46153,
			"sha256":
				"4f981c04b0d064a09ef81e5dfc4930eac1a2fa82829b474d87aaf5dbea45f2ae",
			"width": 512,
			"height": 512,
		},
		{
			"segments": ["AmazingFeature", "image", "purple_lut.png"],
			"size": 246029,
			"sha256":
				"6200b2d70bc9f043d1a7725b48f6c6dedf3e2a45d2bd5028ef91c3fc63519cad",
			"width": 512,
			"height": 512,
		},
		{
			"segments": ["AmazingFeature", "image", "Light_Filter_Start.png"],
			"size": 2334,
			"sha256":
				"bb795f70e76d446391705703212e47f129d2eba292dd22f496a4b353a99e15a7",
			"width": 512,
			"height": 512,
		},
		{
			"segments": ["AmazingFeature", "image", "Light_Filter_End.png"],
			"size": 2446,
			"sha256":
				"8178c8b62641a16a354672f04464547a122c6fe1b5a84daaf2c5c207f52596ef",
			"width": 512,
			"height": 512,
		},
	],
	"streams": [
		{
			"fps": 30,
			"strips": [
				{
					"directory": "AmazingFeature/seq/b",
					"prefix": "b_",
					"startIndex": 34,
					"frames": 32,
					"digits": 1,
					"size": 39846,
					"sha256":
						"6c3d8e3aca4a308f3d06c3e07cf0087303ddaebc8c59201f589999bd5c7bdc50",
					"width": 600,
					"height": 600,
				},
			],
		},
		{
			"fps": 30,
			"strips": [
				{
					"directory": "AmazingFeature/seq/c",
					"prefix": "c_",
					"startIndex": 0,
					"frames": 90,
					"digits": 1,
					"size": 4240832,
					"sha256":
						"91ab87a11a24b0a7f27ab17abd248393225624a8376ce34903fbca689973586c",
					"width": 550,
					"height": 550,
				},
			],
		},
	],
};
