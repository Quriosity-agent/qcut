import { source, picture, type LookProfile } from "./face-look-profile.js";
export const GOTHIC_LOOK: LookProfile = {
	"family": "face-prop",
	"kind": "face-look",
	"layout": "gothic",
	"effectId": "7399498939415760180",
	"name": "哥特",
	"resourceId": "7154061273838129672",
	"packageHash": "798ddfa08fed0c3750febd157602f92b",
	"category": "40042",
	"vip": true,
	"defaultDurationMs": 3000,
	"requiresMatte": false,
	"slider": "effects_adjust_filter",
	"defaultValue": 0.6,
	"secondarySlider": "effects_adjust_size",
	"secondaryDefault": 1,
	"extraControls": [
		{
			"key": "effects_adjust_intensity",
			"defaultValue": 1,
		},
		{
			"key": "effects_adjust_rotate",
			"defaultValue": 1,
		},
	],
	"streams": [],
	files: [
		source({
			"file": "makeupv2/mesh/eyePartFaceU_V2_csvb_1665581317.mesh",
			"size": 35241,
			"sha256":
				"b87388bf53320d8e798eea1a1cb3b0ea311e7f6f8b0c75f82d61224e1cb160d6",
		}),
		source({
			"file": "makeupv2/mesh/maskV2FaceU_V2_cwet_1665581318.mesh",
			"size": 45481,
			"sha256":
				"ddb00202e716c43cbf37c2604c85558972c10f00bc58b8ea86c48b89ce44866c",
		}),
		source({
			"file": "makeupv2/lua/EffectFaceMakeupSystemScript.lua",
			"size": 3297,
			"sha256":
				"3473695328e0ffae69dab8ae8b597c0b8cbdb550b938f4e261b9e1af9a74805c",
		}),
		source({
			"file": "makeupv2/mesh/pupilFaceU_V2_rhap_1665581317.mesh",
			"size": 14834,
			"sha256":
				"ab10173163153a41280a3edfaa35e4e5c610ea561d6a9cf064f87b9a9efb6d49",
		}),
		source({
			"file": "makeupv2/mesh/pupilCutoffFaceU_V2_wpfa_1665581317.mesh",
			"size": 29484,
			"sha256":
				"4572923e8ab4e699e64d23ccf9791ed789df520a727aab4d6152483124b035eb",
		}),
		source({
			"file": "AmazingFeature2999/mesh/Mesh1200wan.mesh",
			"size": 83630,
			"sha256":
				"b6603d9f28c3f8cf0e97001751ad52cec20c6bbd131508d0c7df7f576b0d4a61",
		}),
		source({
			"file": "AmazingFeature/lua/SeekModeScript.lua",
			"size": 10750,
			"sha256":
				"5728f91e11816d7cdb431a5c07f7a3d2e953b6cf7aac065d65b3b50aa57b517d",
		}),
		source({
			"file":
				"AmazingFeature/Library/ShaderData/dd5833a1a963479f617eae8fd3ae3dc7/shaderGLES/25a61186e38500ce21cdf450dc1f61aa.frag",
			"sha256":
				"2deb0f156d1c3bd781cf816771a9294c383ff1df17d88077c5a1ad31fb8b8963",
			"size": 4837,
		}),
		source({
			"file":
				"AmazingFeature/Library/ShaderData/dd5833a1a963479f617eae8fd3ae3dc7/shaderGLES/25a61186e38500ce21cdf450dc1f61aa.vert",
			"sha256":
				"44b8855558a18aac9d9a2f8e4af637c24d87f6897b240732076ed951b11fd4bd",
			"size": 1104,
		}),
		source({
			"file":
				"AmazingFeature/Library/ShaderData/887db2371ddb9eabccd8b54790c856eb/shaderGLES/e1576aed8fae6002fdfccc641bca4aff.frag",
			"size": 13153,
			"sha256":
				"721b4502f3c54705db23d189a4a7925cec5b59674e2f04957c62db049ace9840",
		}),
		source({
			"file": "AmazingFeature/mesh/mask_faceuv22994_mesh.mesh",
			"size": 45481,
			"sha256":
				"b69e1338826e6d5e02a8e7305899a5a3d5229ac6c37e353cebe5e640fcb6dde8",
		}),
	],
	images: [
		picture({
			"file": "AmazingFeature/image/filter1.png",
			"size": 105311,
			"sha256":
				"2df3ace132828a6dc9e9083f400cd4fed4bfbaf9ec52321155ae9ef554d769e3",
			"width": 512,
			"height": 512,
		}),
		picture({
			"file": "makeupv2/image/uawbjtfp1665584702blusher000_qmko_1665407205.png",
			"size": 72322,
			"sha256":
				"b6e2fbf8e1eccb03fd73ca6df9c4e040bdcfeadec5b1980cbb337386fa0ab59c",
			"width": 512,
			"height": 512,
		}),
		picture({
			"file":
				"makeupv2/image/onrtetam1665663962facialfeatures000_tzxq_1665407440.png",
			"size": 44943,
			"sha256":
				"48462f5ebfab9d4d6191d6ae080efd42633462d0fbd528bf300864438b93ee78",
			"width": 512,
			"height": 512,
		}),
		picture({
			"file": "makeupv2/image/cirpycef1665749676eye000_xjne_1665407005.png",
			"size": 155415,
			"sha256":
				"1e520b23b2e4109b774ef1669457f91983be69b9af13dddf114a2a4e70fe24c0",
			"width": 512,
			"height": 262,
		}),
		picture({
			"file": "makeupv2/image/bfyricqx1665670612eye000_csgw_1665407069.png",
			"size": 48300,
			"sha256":
				"f70ef198d395cc468c54841fa8fca8e8bff651edebcd241d1cb9752ee1bd9892",
			"width": 512,
			"height": 262,
		}),
		picture({
			"file": "makeupv2/image/gpmezrib1665639838lips0001_ikgu_1665407150.png",
			"size": 94175,
			"sha256":
				"f68e42115a3cb52ea69a54bdcef32c9a5495d52562f77be4c261d16a75b9b730",
			"width": 459,
			"height": 230,
		}),
		picture({
			"file": "makeupv2/image/qavibxob1665663901lips0000_lmvk_1665407145.png",
			"size": 97029,
			"sha256":
				"ac4636693fcd2b0e38462282f431cdb425a40935f6a5eb1ba635aa495e9955fd",
			"width": 459,
			"height": 230,
		}),
		picture({
			"file": "makeupv2/image/pupilBlend000000000_fnzj_1665407100.png",
			"size": 23636,
			"sha256":
				"782c18740928a468556a693eeeca2c25bf356430ac2ea55a1cec45b6dd030e26",
			"width": 150,
			"height": 150,
		}),
		picture({
			"file": "makeupv2/image/pupilCutoffFaceU_V2_hiot_1665581317.png",
			"size": 13347,
			"sha256":
				"1d92065d246931a45962c3f3ab2d3faf531553cb657d273de8287dd4201f0545",
			"width": 450,
			"height": 230,
		}),
		picture({
			"file": "AmazingFeature2999/image/albedo1.png",
			"size": 85141,
			"sha256":
				"abd254dd18c5dbfb7cefe2879924aaab3c25c8a86652d67a19307ce896c71a9f",
			"width": 512,
			"height": 512,
		}),
		picture({
			"file": "AmazingFeature2999/image/enviromentMask.png",
			"size": 52949,
			"sha256":
				"bbfbca1d37972bc25d04e418f8cfe2503c585597e5eb2f07dc610422cf4bf3c3",
			"width": 900,
			"height": 900,
		}),
		picture({
			"file": "AmazingFeature/image/kira.png",
			"size": 10860,
			"sha256":
				"051f5430e699bc0f8b93b947ee1b29774c78469788ce56b19908bf3f5c1372b0",
			"width": 500,
			"height": 500,
		}),
		picture({
			"file": "AmazingFeature/image/T_Random128x64.png",
			"size": 33933,
			"sha256":
				"0a897c986c063a2f47dc9cd73c5528a5017dada2f4026ac4dcd7ad2a71baae9c",
			"width": 128,
			"height": 64,
		}),
		picture({
			"file": "AmazingFeature/image/mask.png",
			"size": 14236,
			"sha256":
				"f18948a5a2513b9ff786153cfadd2a6adfe27237ce90a2d8677ab79da50121c7",
			"width": 300,
			"height": 300,
		}),
	],
};
