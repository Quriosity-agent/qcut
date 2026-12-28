import type { EyeMakeupProfile } from "./face-makeup.js";
import { SEEK_IMAGING_PRESETS } from "./seek-imaging-presets.js";

function boothShaders({ paths }: { paths: string[] }) {
	const material = SEEK_IMAGING_PRESETS.find(
		(item) => item.kind === "guided-sharpen"
	);
	if (!material || paths.length !== material.stages.length + 1)
		throw new Error("Incomplete photo sharpening stages.");
	// The two layouts rename every shader, but use the same source bytes as guided sharpen.
	return [material.fragment, ...material.stages].map(({ size, sha256 }, i) => ({
		segments: [
			"AmazingFeature_sharp",
			"Library",
			"ShaderData",
			...paths[i].split("/"),
		],
		size,
		sha256,
	}));
}

function boothSequence({
	name,
	fps,
	frames,
	width,
	height,
	size,
	sha256,
}: {
	name: string;
	fps: number;
	frames: number;
	width: number;
	height: number;
	size: number;
	sha256: string;
}) {
	return {
		fps,
		paletteAlpha: true,
		strips: [
			{
				directory: "AmazingFeature_sticker/seq/" + name,
				prefix: name + "_",
				digits: frames > 9 ? 2 : 1,
				startIndex: name.startsWith("s1") && name.endsWith("h") ? 1 : 0,
				frames,
				width,
				height,
				size,
				sha256,
			},
		],
	};
}
const pupilMeshes = [
	{
		"segments": [
			"AmazingFeature_makeup",
			"mesh",
			"pupilFaceU_V2_iajx_1700469125.mesh",
		],
		"size": 14834,
		"sha256":
			"d597e2bec2a987cd7d8b8a6e423e0227534c51cfa1b695bc187f0f72e088f76b",
	},
	{
		"segments": [
			"AmazingFeature_makeup",
			"mesh",
			"pupilCutoffFaceU_V2_mlmj_1700469125.mesh",
		],
		"size": 29484,
		"sha256":
			"fd5507ef05bdecfd3d4398cbc2453fb6aa11a8cfddf7e3f1ff41ee18a6024275",
	},
];
const shared = {
	"family": "face-prop",
	"kind": "face-eye-makeup",
	"category": "38389",
	"vip": false,
	"defaultDurationMs": 3000,
	"requiresMatte": false,
	"slider": "effects_adjust_intensity",
	"defaultValue": 1,
	"secondarySlider": "effects_adjust_texture",
	"secondaryDefault": 0.8,
	"extraControls": [
		{
			"key": "effects_adjust_blur",
			"defaultValue": 0.1,
		},
		{
			"key": "effects_adjust_filter",
			"defaultValue": 0.8,
		},
		{
			"key": "effects_adjust_distortion",
			"defaultValue": 0.7,
		},
		{
			"key": "sticker",
			"defaultValue": 1,
		},
	],
	"scene": {
		"directory": "AmazingFeature_reshape",
		"panelContour": true,
		"size": 229031,
		"sha256":
			"aa24c15d8fd56b19a2ee3a55d4ba59232930822871192796d0d0a865e5eecf3d",
	},
	"mask": {
		"segments": [
			"AmazingFeature_makeup",
			"mesh",
			"maskV2FaceU_V2_zjgy_1700469125.mesh",
		],
		"size": 45481,
		"sha256":
			"714a0483a243df862040c87853c878a4402a72999a290a0e36bf9e72c4b7947a",
	},
	"eye": {
		"segments": [
			"AmazingFeature_makeup",
			"mesh",
			"eyePartFaceU_V2_dtev_1700469125.mesh",
		],
		"size": 35241,
		"sha256":
			"979f5a027311907f990038957e819a05e916ed6841a8f9402072b3635a949321",
	},
	"script": {
		"segments": [
			"AmazingFeature_makeup",
			"lua",
			"EffectFaceMakeupSystemScript.lua",
		],
		"size": 3609,
		"sha256":
			"1490f93cb673200a626b59af888a4badea7d4055b190b3e5a2b0d7a8517a619d",
	},
	"images": [
		{
			"segments": ["AmazingFeature_sharp", "image", "filter.png"],
			"size": 319242,
			"sha256":
				"cbe19dfb2af921b6de15922042f1a8492549ba959edb22167c0e12871dbd66aa",
			"width": 512,
			"height": 512,
		},
		{
			"segments": [
				"AmazingFeature_makeup",
				"image",
				"blusher000_hhve_1700116176.png",
			],
			"size": 19294,
			"sha256":
				"2076370962cb2db3baf29a2688f9ee27424ca149af3446822619643b593686bd",
			"width": 600,
			"height": 600,
		},
		{
			"segments": [
				"AmazingFeature_makeup",
				"image",
				"facialfeatures000_bnbu_1700116217.png",
			],
			"size": 6939,
			"sha256":
				"bc536476fb1fe4db5b46ff4bbddda154194d994ba842827aa1305606661667e8",
			"width": 500,
			"height": 500,
		},
		{
			"segments": [
				"AmazingFeature_makeup",
				"image",
				"eye000_taxn_1700116618.png",
			],
			"size": 19444,
			"sha256":
				"07f52574fa2b6d6b20aea615e4376941b65b194bef7d6ee0dd6adc67c08c02ff",
			"width": 600,
			"height": 307,
		},
		{
			"segments": [
				"AmazingFeature_makeup",
				"image",
				"eye000_plxn_1700116533.png",
			],
			"size": 3236,
			"sha256":
				"8f926b13bd1c985bdf0aba095485bc21081d6381e2bd1ea6f9beb38328c8f2dd",
			"width": 500,
			"height": 256,
		},
		{
			"segments": [
				"AmazingFeature_makeup",
				"image",
				"eye000_svel_1700116442.png",
			],
			"size": 3757,
			"sha256":
				"8a9a67203f35a2b2ce3819ea0bf948809515f7773582831ec9fd06929eecfcbb",
			"width": 500,
			"height": 256,
		},
		{
			"segments": [
				"AmazingFeature_makeup",
				"image",
				"lips0001_fvqc_1700116402.png",
			],
			"size": 30280,
			"sha256":
				"21921fb9e5ba8ec283a74b67910ef22f6054cc0358ea24f5f5856ba7734345d3",
			"width": 460,
			"height": 230,
		},
		{
			"segments": [
				"AmazingFeature_makeup",
				"image",
				"lips0000_vqly_1700116400.png",
			],
			"size": 30703,
			"sha256":
				"dc64a848bdf77789136fa0c18829b7140db42f983b2856cd2b61c6cabd47f92c",
			"width": 460,
			"height": 230,
		},
		{
			"segments": [
				"AmazingFeature_makeup",
				"image",
				"lipsKeypointFaceUOpenMouth_V2_yrsd_1700469125.png",
			],
			"size": 1165,
			"sha256":
				"f99429a3f80948bf014bae43dc1382233aeeea45d1201c9b596c0b66b4b561d1",
			"width": 460,
			"height": 230,
		},
		{
			"segments": [
				"AmazingFeature_makeup",
				"image",
				"pupilBlend000000000_qioj_1700116558.png",
			],
			"size": 16310,
			"sha256":
				"b7c8d8a108945e50f7194349c9fab417507246ff4a94cbb4d764a818c13000a5",
			"width": 139,
			"height": 139,
		},
		{
			"segments": [
				"AmazingFeature_makeup",
				"image",
				"pupilCutoffFaceU_V2_gnog_1700469125.png",
			],
			"size": 13347,
			"sha256":
				"1d92065d246931a45962c3f3ab2d3faf531553cb657d273de8287dd4201f0545",
			"width": 450,
			"height": 230,
		},
	],
} as const;
export const FACE_BOOTHS: readonly EyeMakeupProfile[] = [
	{
		...shared,
		"effectId": "7399498343883230504",
		"resourceId": "7309480138486321715",
		"packageHash": "103ce16e82ad8d55bac3c8727ac96d9f",
		"name": "氛围大头贴",
		"streams": [
			boothSequence({
				name: "s3b2",
				fps: 10,
				frames: 20,
				width: 500,
				height: 445,
				size: 182936,
				sha256:
					"50ccfb462b3ba295a26618ebd0e520da0d200f0a8668042162a2f1e42f26553b",
			}),
			boothSequence({
				name: "s3t2",
				fps: 10,
				frames: 20,
				width: 500,
				height: 445,
				size: 115574,
				sha256:
					"8d0eaf8ca877d79e4777b1bf78d1449222e00814874354c0ce47c4961efb642d",
			}),
			boothSequence({
				name: "s3b1",
				fps: 10,
				frames: 20,
				width: 500,
				height: 445,
				size: 450721,
				sha256:
					"039797d03e09c5e5034896aa2b63e07036ba97b5a341c0e438a963b875451bd4",
			}),
			boothSequence({
				name: "s3t1",
				fps: 10,
				frames: 20,
				width: 500,
				height: 445,
				size: 44070,
				sha256:
					"a2dfd196a240ea4393f9cfbeff388482775b6ce1813ed126f4ef44e005fd36aa",
			}),
			boothSequence({
				name: "s3b1h",
				fps: 10,
				frames: 1,
				width: 401,
				height: 500,
				size: 19536,
				sha256:
					"beb54a24520c7ef3194e27e7924a1de8156bfaaae644cc9d90043da0038cb0c6",
			}),
			boothSequence({
				name: "s3t1h",
				fps: 10,
				frames: 1,
				width: 118,
				height: 500,
				size: 4042,
				sha256:
					"aba3f0e9d8e00a9ca69c9ca7be7b155c6e02c6a26a365e547586c1a7ed0c1fae",
			}),
		],
		"booth": {
			pupilMeshes,
			shaders: boothShaders({
				paths: [
					"ca23611303f60f0733ebecfdf3de2f8a/shaderGLES/ae46a99f312b26478aed83f40d0ceb72.frag",
					"eac0659da8b24db9431954a1f2ade6f5/shaderGLES/94ef4c51a22e396e47589b410a318fba.frag",
					"7bfc0d41f306466b70b0f03d926f496b/shaderGLES/05153b7b3eac9e3aeae1fd734c1f5964.frag",
					"3f060e77b7341c204a1e41537c611a4c/shaderGLES/ffb70eee359839ce28d4729efeda1960.frag",
					"c33b864e2fd074665ab956aa0a188519/shaderGLES/75d58fde1b601d09a9ec8e7c1b5d765e.frag",
					"52bac484e99d680232d1212d84e2c069/shaderGLES/8d63d991d053c0d707ddf39966c8611e.frag",
					"e9e8377186532b737645a226b07241d5/shaderGLES/2ec2ca91f77364a76dea7e9ab3148392.frag",
					"9a225eed2f2317bc22a6566ee74a5e8f/shaderGLES/2c634fd2a7c3139c049511ae31812401.frag",
					"dfff705dcfff9d708d9d870f6a3e401d/shaderGLES/0f7736f199d45830d34758cdc1cd2618.frag",
				],
			}),
			"layout": "hearts",
			"scene": {
				"segments": ["AmazingFeature_sticker", "main.scene"],
				"size": 4469,
				"sha256":
					"392c9630343ea0bc2d624013f288114908f2f08b8ae5168bdbc2e95e66bacef1",
			},
			"controller": {
				"segments": ["AmazingFeature_sticker", "lua", "SeekModeScript.lua"],
				"size": 3977,
				"sha256":
					"9491bec87d148288cdc19783c0055681f1ab83fb8bf7c5d0cc45c7ca98b375f1",
			},
		},
		"images": [
			...shared.images,
			{
				"segments": ["AmazingFeature_sticker", "image", "s31021c1.png"],
				"size": 28630,
				"sha256":
					"e6d828a90a81d9c8418d6f06d1847d05cd5dc8813805bdd85e52f18417ade351",
				"width": 500,
				"height": 667,
			},
		],
	},
	{
		...shared,
		"effectId": "7399498424015473972",
		"resourceId": "7309039877796925978",
		"packageHash": "29b87b0b0f0f8ad9eb82b85a798c07af",
		"name": "日系大头贴",
		"streams": [
			boothSequence({
				name: "s1f1",
				fps: 7,
				frames: 3,
				width: 500,
				height: 146,
				size: 13373,
				sha256:
					"40b8712f3205d6fd853aba2dff67d5146057b59fce76d7cab56e21e2fcf8ae5e",
			}),
			boothSequence({
				name: "s1f2",
				fps: 7,
				frames: 3,
				width: 500,
				height: 290,
				size: 51201,
				sha256:
					"3392e0aed08426b0dc1093ddf8f70cb381adcf9f6f5af03d33ce29aa6c4fb3e8",
			}),
			boothSequence({
				name: "s1b1",
				fps: 7,
				frames: 3,
				width: 500,
				height: 398,
				size: 38539,
				sha256:
					"5974b9223c1652781d8fb047295e84c46306f36c379c72007f8c3da8cf230f0c",
			}),
			boothSequence({
				name: "s1t1",
				fps: 7,
				frames: 3,
				width: 500,
				height: 384,
				size: 14348,
				sha256:
					"e97db23f6cfa9752e799f8c05f0d6784347c55cfa89637206b2bbb9ddd4ea78f",
			}),
			boothSequence({
				name: "s1b1h",
				fps: 7,
				frames: 3,
				width: 342,
				height: 500,
				size: 34372,
				sha256:
					"593dd9325ee0e2f85a9a8922b9d1b714dd8f6eb8d11b40055ac4663a597ce60a",
			}),
			boothSequence({
				name: "s1t1h",
				fps: 7,
				frames: 3,
				width: 139,
				height: 500,
				size: 7647,
				sha256:
					"c1e6a354824a53260fc2c19ab5cb8111143139b1a1635aecb3e0607441d4ec10",
			}),
		],
		"booth": {
			pupilMeshes,
			shaders: boothShaders({
				paths: [
					"279b991199f1d123949bb817a16c95ca/shaderGLES/a760afcfd030995fa71685e310903e00.frag",
					"a57b1f0a2a3a6cc7022badc06826eea0/shaderGLES/4533a688a3c82208178d9848cf2720ac.frag",
					"a9842afb0f525ef23f84dd433f128276/shaderGLES/91bad72d01dc46af50895fcf58bc2bc5.frag",
					"0b326a414a6cbeade4e6f813887f06f6/shaderGLES/918cdebc05ae7d15da177cae25a46753.frag",
					"9e02a9aa47151776d566ae1cb0da95e4/shaderGLES/1594a6df6dacab5d28ba7249f0f84521.frag",
					"eb5c025d19fc3dbb03c33d1609e44f58/shaderGLES/a2ce3204e9b58bfa61b52ab3811d1be6.frag",
					"a32bdbf4864ffbc01cd78875245a8ef1/shaderGLES/2bfa5c2738a84150194507377eb79c86.frag",
					"a937e67982d77c6a936c1894c34056cf/shaderGLES/1de3506ea7b9424a0d1f748e87704e4d.frag",
					"6cf183573f9e2eeda94164e9bbc1963b/shaderGLES/5e54fa5600c88540708feafecd11e7ee.frag",
				],
			}),
			"layout": "kitten",
			"scene": {
				"segments": ["AmazingFeature_sticker", "main.scene"],
				"size": 11328,
				"sha256":
					"08efb131554f0f1f6a1eab1e11b7ea3adf53dd1f991260d893c7a2e449459dcc",
			},
			"controller": {
				"segments": ["AmazingFeature_sticker", "lua", "SeekModeScript.lua"],
				"size": 3808,
				"sha256":
					"26abb195e1342dece4a2588e838e95126930d6367787979c4acb31397a26e43d",
			},
		},
	},
];
