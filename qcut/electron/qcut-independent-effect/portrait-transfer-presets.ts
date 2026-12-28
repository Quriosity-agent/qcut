import { picture, source, type LookProfile } from "./face-look-profile.js";
export interface PortraitFlowProfile
	extends Omit<LookProfile, "kind" | "layout"> {
	kind: "portrait-transfer";
	layout: "aged" | "cartoon";
}
export const PORTRAIT_FLOW: readonly PortraitFlowProfile[] = [
	{
		"family": "face-prop",
		"kind": "portrait-transfer",
		"layout": "aged",
		"effectId": "7399498109098790179",
		"name": "变老-美颜",
		"resourceId": "7226689898118386237",
		"packageHash": "7ff35a01c3718ac3470ac12807f520be",
		"category": "32026",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "",
		"defaultValue": 0,
		"streams": [],
		images: [
			picture({
				"file": "AmazingFeature/image/mask.png",
				"size": 327964,
				"sha256":
					"ad99645cb17afdd22a7eaf1fab59f0f5df6f449adb4edcaa2d9b4262a24c8c26",
				"width": 1000,
				"height": 1000,
			}),
			picture({
				"file": "AmazingFeature/image/qfcpnkqo_1680762597.png",
				"size": 55770,
				"sha256":
					"eb4fa766fc747bd4098ed24caa2e9c2d7698c2e290a80a82fa56ad727692f021",
				"width": 512,
				"height": 512,
			}),
		],
		files: [
			source({
				"file": "algorithmConfig.json",
				"size": 2466,
				"sha256":
					"53c817750e0f3119763f8b049a4d5660aa6c2d38954e7c7080a2ae16a6483b76",
			}),
			source({
				"file": "AmazingFeature/main.scene",
				"size": 231655,
				"sha256":
					"1a7ffa76bef6e82bcfdf1bb3ee303d8b40f6cd058a63c08eacdce2429af4f4a0",
			}),
			source({
				"file":
					"AmazingFeature/Library/ShaderData/c0f32160fecd978474ee332766f4d5e1/shaderGLES/a6f141865bd8753bc86bdce61bd94cde.frag",
				"size": 1594,
				"sha256":
					"90a69bd969d63c00312b7d4a0d3314b56c11289cb5a2e0877377195eb796787b",
			}),
			source({
				"file": "AmazingFeature/lua/Agame.lua",
				"size": 7811,
				"sha256":
					"69744ec97c0352d68dced19ab5a494aca92274ea308c3144ad4c94bad6df0fe1",
			}),
		],
	},
	{
		"family": "face-prop",
		"kind": "portrait-transfer",
		"layout": "cartoon",
		"effectId": "7399497918765436195",
		"name": "卡通脸",
		"resourceId": "7205481536240489019",
		"packageHash": "501b309dac3169c8b938fa785878cf3d",
		"category": "32026",
		"vip": false,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "",
		"defaultValue": 0,
		"streams": [],
		images: [
			picture({
				"file": "AmazingFeature/image/mask.png",
				"size": 41242,
				"sha256":
					"25df4cbfe7b899a34c10d257fd733e5491ae85a848d22f203edc0d524c9f9527",
				"width": 320,
				"height": 320,
			}),
			picture({
				"file": "AmazingFeature_makeup/image/filter_tbgz_1675323183.png",
				"size": 2409,
				"sha256":
					"7511e4f087dff35a10c1c22e18f1b3f6468a22c251abfb2cc2692f28dccf4ae3",
				"width": 512,
				"height": 512,
			}),
			picture({
				"file": "AmazingFeature_makeup/image/blusher_female.png",
				"size": 64068,
				"sha256":
					"ce710fcefefd6a272bc660e244ddf77dc25253bec9280cc6bca37a58128cf5af",
				"width": 512,
				"height": 512,
			}),
			picture({
				"file": "AmazingFeature_makeup/image/xiurong_female.png",
				"size": 29707,
				"sha256":
					"6103846c6832e68aeb6d2e5650b77040931a6248b3c424daaaea9cf3913ad64a",
				"width": 512,
				"height": 512,
			}),
			picture({
				"file": "AmazingFeature_makeup/image/blusher_male.png",
				"size": 66002,
				"sha256":
					"d6e166cd9c30c4898793ae444cc5f0b517c75bd6c3af081a59a9bf7014c44223",
				"width": 512,
				"height": 512,
			}),
			picture({
				"file": "AmazingFeature_makeup/image/xiurong_male.png",
				"size": 17354,
				"sha256":
					"65fb1aef3039b5dbb680df058d8abfb31cb3c03b86331a111b31383abd308f29",
				"width": 512,
				"height": 512,
			}),
		],
		files: [
			source({
				"file": "algorithmConfig.json",
				"size": 3655,
				"sha256":
					"a086b203aa02e90b6574ae1845df9a92cc53ff112cc213bd88a058c81e0dc70c",
			}),
			source({
				"file": "AmazingFeature/main.scene",
				"size": 2787,
				"sha256":
					"35b497d855296214100a79d79fcc0cfe5cd356e32bded076d5fd75e33e7239b9",
			}),
			source({
				"file":
					"AmazingFeature/Library/ShaderData/cdba6b27b493e943f757feb21209a138/shaderGLES/6840ffc3b7c71fe3c78a21b8ee307861.frag",
				"size": 997,
				"sha256":
					"c5008aa73a51992dd28734bfa12b2fdb9c4c2d56d31099b4d65ac4fec51742cf",
			}),
			source({
				"file":
					"AmazingFeature_makeup/mesh/maskV2FaceU_V2_cfid_1675326955.mesh",
				"size": 45481,
				"sha256":
					"ddb00202e716c43cbf37c2604c85558972c10f00bc58b8ea86c48b89ce44866c",
			}),
			source({
				"file": "AmazingFeature_makeup/lua/EffectFaceMakeupSystemScript.lua",
				"size": 8825,
				"sha256":
					"45536537dacdb07890007ac9560d32c67ddc29a235ff39890afb9d8059a61ae8",
			}),
			source({
				"file": "AmazingFeature_bigHead/lua/cmdBuffer.lua",
				"size": 16690,
				"sha256":
					"dda23f4aa0341a433b051b0f2ecffb395cbd46aaf5b1dcb217dd60c7f4174f39",
			}),
			source({
				"file": "AmazingFeature/alg/MainSystem.js",
				"size": 8228,
				"sha256":
					"4a65d8be9495c1f27fa529928fcf183f68837e3d4e6ca01f733b7c706c17a1e8",
			}),
		],
	},
];
