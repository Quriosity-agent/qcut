interface Resource {
	file: string;
	size: number;
	sha256: string;
}
interface TemplateAssets {
	data: Resource;
	images: readonly (Resource & { id: string; width: number; height: number })[];
	shaders: readonly Resource[];
	video?: Resource;
}

export const TEMPLATE_ASSETS: Readonly<Record<string, TemplateAssets>> = {
	"7548426771805343003": {
		"data": {
			"file": "data.json",
			"size": 140918,
			"sha256":
				"2c3f7ba6c24a5d9a3aaa90a582e5984dd2fb9a97e481d1df489830e2bc8aee36",
		},
		"shaders": [],
		"images": [],
	},
	"7584420975496760639": {
		"data": {
			"file": "data.json",
			"size": 28755,
			"sha256":
				"defed561185e9eee8878cf484372ef1e1ca61cf35d7be60f5427fbafa04ef481",
		},
		"shaders": [],
		"images": [],
	},
	"7584010507246488838": {
		"data": {
			"file": "data.json",
			"size": 14590,
			"sha256":
				"fad69dc21ddd8fcdd19b959ff86d87abc4a6bb768b5f1c7961a5d6d7d163e9b1",
		},
		"shaders": [
			{
				"file":
					"lumi/CC_Page_Turn/AmazingFeature/effects/LumiPageTurn/shaderLib/shaderGLES/9777e7321ac2ec20ae1a00760883649e.frag",
				"size": 5681,
				"sha256":
					"87f44fd4cd8aec435aa5c9d3635afdce83b2e2d02e4980e36b0f1f772c863be8",
			},
		],
		"images": [],
	},
	"7589179163861339455": {
		"data": {
			"file": "data.json",
			"size": 15433,
			"sha256":
				"4c5c6679c11c4df26002d2a4f5d1cc88ab3fcba3ad314299cebf67babe2e7ad3",
		},
		"shaders": [],
		"images": [],
	},
	"7651847893602651416": {
		"data": {
			"file": "data.json",
			"size": 305140,
			"sha256":
				"762182784ef1bee170468e1ade1ed3852ca3010735ff75f0f7de37776d1f28d9",
		},
		"shaders": [],
		"images": [
			{
				"file": "images/img_0.png",
				"size": 107191,
				"sha256":
					"78b15b2b98c6baa8292c3f6752f6a24312d796a42f523eaed0bd6f45ddabe63e",
				"id": "image_0",
				"width": 500,
				"height": 500,
			},
			{
				"file": "images/img_1.png",
				"size": 56491,
				"sha256":
					"727b7fc94dd413fde673aa5c770ecfc285f821dd667ea85f74efbfc94d2303e1",
				"id": "image_1",
				"width": 282,
				"height": 500,
			},
			{
				"file": "images/img_2.png",
				"size": 86302,
				"sha256":
					"71cf7a1c0edb6910bb11c46b8f760fb32d29a23738655af573dbc825c6a22b93",
				"id": "image_2",
				"width": 500,
				"height": 282,
			},
			{
				"file": "images/img_3.png",
				"size": 42964,
				"sha256":
					"190219e1316f4b714ae8ebf789ce0a6ad033ba191b7352f87807b26db53aa933",
				"id": "image_3",
				"width": 231,
				"height": 500,
			},
			{
				"file": "images/img_4.png",
				"size": 65290,
				"sha256":
					"c9d7e9f03b89779a4894a6609ac0a027d5218ed5b0a60391cc9230b327569877",
				"id": "image_4",
				"width": 500,
				"height": 250,
			},
			{
				"file": "images/img_5.png",
				"size": 91529,
				"sha256":
					"1b14cd86d95a5e8b336ea08f91a8739e5cdbddf5842128be031447613b4b39e7",
				"id": "image_5",
				"width": 375,
				"height": 500,
			},
			{
				"file": "images/img_6.png",
				"size": 94448,
				"sha256":
					"5d4a6babc8c1f74424f23d5385d8820fb129a3509f0f3bbecfeb4f6429643b29",
				"id": "image_6",
				"width": 500,
				"height": 375,
			},
			{
				"file": "images/img_7.png",
				"size": 69035,
				"sha256":
					"d7bd35dc17078b1e8ca7cf63421dde03d70a0e19422dbf279948ac2f339d0a53",
				"id": "image_7",
				"width": 500,
				"height": 270,
			},
			{
				"file": "images/img_8.png",
				"size": 55883,
				"sha256":
					"d0466119d6f0a1400e2da128ee7ba54cef1812ee72790c7b21348d279d551be1",
				"id": "image_8",
				"width": 500,
				"height": 213,
			},
		],
		"video": {
			"file": "images/vid_0.mp4",
			"size": 532319,
			"sha256":
				"8125bf6c01723ceaa461b83c200d7ade3627a65508604476770a33f9fc8163c5",
		},
	},
	"7565817836887690559": {
		"data": {
			"file": "data.json",
			"size": 290036,
			"sha256":
				"b2e2478976d2b8ee4fd1cb99c6fc44b05da23e946715d86ff87cb416c986bd3f",
		},
		"shaders": [
			{
				"file":
					"lumi/Cube/AmazingFeature/effects/LumiCube/xshader/shaderLib/shaderGLES/321acdff9eed2c37e5cf234739225d86.frag",
				"size": 6241,
				"sha256":
					"6316391db8a065a57cce2335125cc1e1ec24fd451bcd927847e02b70f87945c5",
			},
			{
				"file":
					"lumi/DistortBlur/AmazingFeature/effects/LumiDistortBlur/xshader/shaderLib/shaderGLES/08139d0c2a475a40257c3fb0976ed140.frag",
				"size": 987,
				"sha256":
					"397083787a69dcaf7b506dda74d2b397bd476f187eb9a42b3938a0db087584b8",
			},
			{
				"file":
					"lumi/DistortBlur/AmazingFeature/effects/LumiDistortBlur/xshader/shaderLib/shaderGLES/a7e6d8caf008bd58a09b6301f49e49a6.frag",
				"size": 1683,
				"sha256":
					"d6be27269d6d0a9b40166ed6672b70de1972301a7f6570c7c20e5dd3de87e375",
			},
			{
				"file":
					"lumi/DistortBlur/AmazingFeature/effects/LumiDistortBlur/xshader/shaderLib/shaderGLES/fa02dfab5da5fbf76b0bd15b9651d77a.frag",
				"size": 4447,
				"sha256":
					"93814ddee4ece4bcba035d358bcf238a307c62df3584b113dbe61aec7ad693c9",
			},
			{
				"file":
					"lumi/Turbulence/AmazingFeature/effects/LumiTurbulenceDisplacement/xshader/shaderLib/shaderGLES/1604862b8a19b0266f14b1a16302df85.frag",
				"size": 19365,
				"sha256":
					"aff01ca94923fc322511631b8daf151e9b42f8968b022bc87c124668e31471c7",
			},
			{
				"file":
					"lumi/Turbulence/AmazingFeature/effects/LumiTurbulenceDisplacement/xshader/shaderLib/shaderGLES/69a67bca034123776bcb475661cfc9a8.frag",
				"size": 7570,
				"sha256":
					"89a5b5cce945fec2902ef5d0889178f826153581a7f118a0cb6f51a129a13213",
			},
		],
		"images": [
			{
				"file": "images/img_0.png",
				"size": 25007,
				"sha256":
					"23ea97a0fbc7673f03238b656a142feeac26c5baea24e3131bf3cb5b6405b77c",
				"id": "image_0",
				"width": 540,
				"height": 540,
			},
			{
				"file": "images/img_9.png",
				"size": 1267,
				"sha256":
					"f8ce2e8f1a0acfd78e38c3addb2c570e18a3e42d3150276da19d09397489492d",
				"id": "image_9",
				"width": 300,
				"height": 300,
			},
		],
	},
	"7647033239089024280": {
		"data": {
			"file": "data.json",
			"size": 59783,
			"sha256":
				"44e1d6052548a462872602ca9518a95cdca3bf7919c7a6757e4a82f7b057d5d8",
		},
		"shaders": [],
		"images": [],
	},
	"7545695536360246579": {
		"data": {
			"file": "data.json",
			"size": 187246,
			"sha256":
				"1bcd64d29228e1a6a45aa76162f42f9bb69f4e97ac940cf919fce24f45a29714",
		},
		"shaders": [],
		"images": [],
	},
	"7603629365913586980": {
		"data": {
			"file": "data.json",
			"size": 36121,
			"sha256":
				"f53630acd03dbdafa3bc82d8cd585ed4e3e21b1dbdf76f155cd4018f1d231097",
		},
		"shaders": [
			{
				"file":
					"lumi/0103eb2d3d/AmazingFeature/effects/LumiRoundCorner/xshader/shaderLib/shaderGLES/7094e5583224dcba9aeac6c665d38b34.frag",
				"size": 518,
				"sha256":
					"ac44abbe22d4736745d9779e421ec862e48cc18fb4caf261845d0bd95804de2b",
			},
		],
		"images": [],
	},
	"7587707773853388051": {
		"data": {
			"file": "data.json",
			"size": 71177,
			"sha256":
				"5457aec7b40165db841c53428fe6151dae1f40a792baf0f81cd24d5f6c1b342a",
		},
		"shaders": [
			{
				"file":
					"lumi/FXAA/AmazingFeature/effects/LumiFXAA/xshader/shaderLib/shaderGLES/376d1e43ef10ad0cb092fe7e5d9e6b98.frag",
				"size": 9671,
				"sha256":
					"d97459c7aeaf6ca5e737ebe9ce69b7e98fc3293e753000e12482036dd2e10126",
			},
			{
				"file":
					"lumi/6a239df4b1/AmazingFeature/effects/LumiAnimSeqLoadAndCrop/xshader/shaderLib/shaderGLES/eade43c2f1bac03288c074b3071433fe.frag",
				"size": 3669,
				"sha256":
					"cad2966ff735e42a7a8216d079ed833dd1f40764b1a19f39e2a711f038209109",
			},
		],
		"images": [
			{
				"file": "images/img_0.png",
				"size": 234496,
				"sha256":
					"ded722d93dd627a7cf6f2d984b1a269d23cd7cc6b7d3f16b2c756b9c2d294c73",
				"id": "image_0",
				"width": 574,
				"height": 394,
			},
			{
				"file": "images/img_1.png",
				"size": 482464,
				"sha256":
					"6cdfd6bfbafc0c471630ea1ca64bf6456543bdb8b872da76e77e7890ff64b216",
				"id": "image_1",
				"width": 648,
				"height": 627,
			},
			{
				"file": "images/img_2.png",
				"size": 491529,
				"sha256":
					"8831143f273e3bf7b81ae25f565097953b0cd0ad77d616ca6a05b3a29e88921c",
				"id": "image_2",
				"width": 944,
				"height": 613,
			},
			{
				"file": "images/img_4.png",
				"size": 5149,
				"sha256":
					"f5cdf6aaa4ae4b28c668b3ce39692ffd96664125dcb998da47638bcfbb3b68ad",
				"id": "image_4",
				"width": 808,
				"height": 805,
			},
			{
				"file": "images/img_5.png",
				"size": 1033402,
				"sha256":
					"e9ec300ea79bcc78f3ee9dc048ae37978e9a488425db69903d6870bad2a611de",
				"id": "image_5",
				"width": 902,
				"height": 900,
			},
			{
				"file": "images/img_8.png",
				"size": 749643,
				"sha256":
					"d3488585a186988c6f5642323fbfe50a20684ad48ad973d66bbe8024aa35d1bc",
				"id": "image_8",
				"width": 943,
				"height": 920,
			},
			{
				"file": "images/img_9.png",
				"size": 1460565,
				"sha256":
					"5a0fe46edb162e3b31603685ace7b4532a402c9d45a6e40f5e33db22edaae7a5",
				"id": "image_9",
				"width": 1080,
				"height": 1080,
			},
		],
	},
	"7649657765509467416": {
		"data": {
			"file": "data.json",
			"size": 7261,
			"sha256":
				"b5f91eb4ed516222fa07ad3da2f3e3dde2bea2fc4b1eed1ea2aaf7de954b9ccc",
		},
		"shaders": [],
		"images": [],
	},
	"7589171366734138660": {
		"data": {
			"file": "data.json",
			"size": 13802,
			"sha256":
				"772dd7ab01cd2180e20dc9afdc0d49165a2449c489d86a9e22d98918a0260c3a",
		},
		"shaders": [],
		"images": [],
	},
	"7637092312371187006": {
		"data": {
			"file": "data.json",
			"size": 11763,
			"sha256":
				"89b28962234f94ee73e0c8d0bac1c7c20332833b400b91385096a31c810662ef",
		},
		"shaders": [],
		"images": [],
	},
	"7629238590526147865": {
		"data": {
			"file": "data.json",
			"size": 1414258,
			"sha256":
				"5ab6fe210efee1b034556014f85d757d280518531797a7387d420002ddb3b8d4",
		},
		"shaders": [],
		"images": [],
	},
};
