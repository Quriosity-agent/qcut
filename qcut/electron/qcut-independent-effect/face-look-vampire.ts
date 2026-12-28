import { source, picture, type LookProfile } from "./face-look-profile.js";
export const VAMPIRE_LOOK: LookProfile = {
	"family": "face-prop",
	"kind": "face-look",
	"layout": "vampire",
	"effectId": "7399498619201621283",
	"name": "吸血鬼",
	"resourceId": "7154356694376518158",
	"packageHash": "c560f8982d276a2824147698951751cd",
	"category": "40042",
	"vip": true,
	"defaultDurationMs": 3000,
	"requiresMatte": true,
	"slider": "effects_adjust_color",
	"defaultValue": 0,
	"secondarySlider": "effects_adjust_texture",
	"secondaryDefault": 1,
	"extraControls": [
		{
			"key": "effects_adjust_filter",
			"defaultValue": 1,
		},
	],
	"streams": [
		{
			"fps": 16,
			"strips": [
				{
					"directory": "AmazingFeature_smog/seq/clipname2",
					"prefix": "clipname1_",
					"digits": 3,
					"startIndex": 0,
					"width": 360,
					"height": 640,
					"frames": 24,
					"size": 899035,
					"sha256":
						"1f247bdb125861da4a2024324c2b9b859d52eed95281fd2ccffcc4b3388a5d42",
				},
			],
			"paletteAlpha": true,
		},
		{
			"fps": 16,
			"hold": true,
			"strips": [
				{
					"directory": "AmazingFeature_bat/seq/clipname1",
					"prefix": "clipname1_",
					"digits": 3,
					"startIndex": 0,
					"width": 540,
					"height": 960,
					"frames": 28,
					"size": 341353,
					"sha256":
						"0de71d0bf69aeed078a0a2a426e53c6df3ff6ccc59107043605f9f06084b7219",
					"fileNumbers": [
						0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 34,
						36, 37, 64, 65, 66, 67, 68, 70, 71,
					],
				},
			],
			"paletteAlpha": true,
		},
	],
	files: [
		source({
			"file": "AmazingFeature_makeup/mesh/eyePartFaceU_wffn_1665726001.mesh",
			"size": 35080,
			"sha256":
				"d0d1b9487af831153a05db25787b6bd574fdaf968c30a70a21a279ae6f7b2ca6",
		}),
		source({
			"file": "AmazingFeature_makeup/mesh/maskV2FaceU_qqun_1665726000.mesh",
			"size": 45320,
			"sha256":
				"19fa9a582e16ba7b592352c24a201ff92424c429df6c6c2f309bfadfda4700ed",
		}),
		source({
			"file": "AmazingFeature_makeup/lua/EffectFaceMakeupSystemScript.lua",
			"size": 3676,
			"sha256":
				"1ae01c128eab8714f7fc02cb9f4cd84da486478ea02aad50947ce5cfa525cd57",
		}),
		source({
			"file": "AmazingFeature_makeup/mesh/pupilFaceU_tequ_1665726001.mesh",
			"size": 14697,
			"sha256":
				"19b1940550fab3703a5b3d435babf3f6d8e55ad939a522872cff5c7fc0e7d056",
		}),
		source({
			"file":
				"AmazingFeature_makeup/mesh/pupilCutoffFaceU_mwox_1665726001.mesh",
			"size": 29347,
			"sha256":
				"29aafdbef1f13823738b93ececec5d19e2a20d776935627a023309378f21c05f",
		}),
		source({
			"file": "AmazingFeature_blood/mesh/Mesh1200wan.mesh",
			"size": 83589,
			"sha256":
				"9c13102f6420c296b8667f140e8241a52a30ea42e8bc9aecf6e03115cd9e932a",
		}),
		source({
			"file": "AmazingFeature_eye/xshader/blend.frag",
			"size": 1603,
			"sha256":
				"32b88d43c8ec0cf884985a909d83e08af857c2a8e4e5cd1f515f8f064c444259",
		}),
		source({
			"file": "AmazingFeature_smog/lua/SeekModeScript.lua",
			"size": 4541,
			"sha256":
				"e67142486d39681115f33b85104b15cc43d435f1e1a2250bb7a1ae1e66a7cd4a",
		}),
		source({
			"file": "AmazingFeature_bat/lua/SeekModeScript.lua",
			"size": 3237,
			"sha256":
				"fe376206d0e9e98a056a197bf50f7146c0a35afcfbab892a574a750a18bee7ca",
		}),
	],
	images: [
		picture({
			"file": "AmazingFeature_filter/image/filter.png",
			"size": 225155,
			"sha256":
				"dd36bf8c701722024f005ebdfde25ad126897f71371c60bebc712b45a88f9dca",
			"width": 512,
			"height": 512,
		}),
		picture({
			"file":
				"AmazingFeature_makeup/image/vlhptwii1665553271grtitmsw_1634720443utzn.png",
			"size": 28256,
			"sha256":
				"ba31b137159d71ec31d6208c07fdbfcd7de6b6e6f6e2697d3254d4a4e30d4e25",
			"width": 512,
			"height": 512,
		}),
		picture({
			"file":
				"AmazingFeature_makeup/image/yzqqshow1665553259valyalyg_1634719151utzn.png",
			"size": 13680,
			"sha256":
				"9261ef39f4b48c8b8ceefbbeac29ff826d9b6fc963b0e9ce5d6a74cb9aef61c9",
			"width": 512,
			"height": 512,
		}),
		picture({
			"file":
				"AmazingFeature_makeup/image/rrsprspk1665554170zpybrpku_1634719098utzn.png",
			"size": 26245,
			"sha256":
				"ef4c544a67a7aa64463734651980e29770e45a258b6b4f99979f28bb0e3707b8",
			"width": 500,
			"height": 250,
		}),
		picture({
			"file":
				"AmazingFeature_makeup/image/vqfxuvpp1665554251kjglknen_1634719134utzn.png",
			"size": 27948,
			"sha256":
				"052ee0390b7d4ff3a4ca94e8f201c9fa3d9bfade775592c44a9d001fd2383cbf",
			"width": 500,
			"height": 250,
		}),
		picture({
			"file":
				"AmazingFeature_makeup/image/pssvwqfk1665553713czjfcigi_1634720477utzn.png",
			"size": 49177,
			"sha256":
				"5774c755c20b47dae9ca0eb910268c8401f5c69fc61785439a782f771a759d8e",
			"width": 250,
			"height": 125,
		}),
		picture({
			"file":
				"AmazingFeature_makeup/image/cejwczdc1665553720ribvjkmp_1634720477utzn.png",
			"size": 51613,
			"sha256":
				"00e463612abb26562ded34d898f997d4519f34202b352b4836a1d51717801585",
			"width": 250,
			"height": 125,
		}),
		picture({
			"file":
				"AmazingFeature_makeup/image/xoxjwxvh1665553464pupilBlend000000000_nqop_1634720492utzn.png",
			"size": 27463,
			"sha256":
				"4341ab82ed1759107ef755a4b03373c0b3edb4c78e3a446fba41eeca22abfd73",
			"width": 139,
			"height": 139,
		}),
		picture({
			"file":
				"AmazingFeature_makeup/image/pupilCutoffFaceU_V2_rrsj_1665726001.png",
			"size": 13347,
			"sha256":
				"1d92065d246931a45962c3f3ab2d3faf531553cb657d273de8287dd4201f0545",
			"width": 450,
			"height": 230,
		}),
		picture({
			"file": "AmazingFeature_eye/image/clipname1_000.png",
			"size": 28276,
			"sha256":
				"e2fe8ea07e77c50dbbae57eb194fefbcd72de69d312ef720980c8c8f4b6487df",
			"width": 350,
			"height": 304,
		}),
		picture({
			"file": "AmazingFeature_blood/image/makeup3d_open.png",
			"size": 33904,
			"sha256":
				"af25c0a70a8df5d55c1586c38fecfadb7bcc5de809061f0b2f2572004d25752e",
			"width": 512,
			"height": 512,
		}),
	],
};
