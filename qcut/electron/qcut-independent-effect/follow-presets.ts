import { RETIME_PROFILES } from "./follow-retime-presets.js";
import type { EffectAsset } from "./texture-asset.js";
import type { SeekFaceProfile } from "./seek-face.js";
export interface ImageFollowProfile
	extends Omit<SeekFaceProfile, "rig" | "kind" | "streams" | "requiresMatte"> {
	kind: "face-follow";
	layout: "crowd" | "tilt" | "pulse";
	requiresMatte: false;
	choreography: { size: number; sha256: string };
}

export type FollowProfile =
	| ImageFollowProfile
	| (Omit<ImageFollowProfile, "layout" | "choreography"> & {
			layout: "retime";
			choreography: EffectAsset;
			animation: EffectAsset;
			controllers: readonly EffectAsset[];
			shaders: readonly EffectAsset[];
	  })
	| (Omit<ImageFollowProfile, "layout"> & {
			layout: "push";
			shaders: [EffectAsset, EffectAsset];
	  });
export const FOLLOW_PROFILES: readonly FollowProfile[] = [
	{
		"family": "face-prop",
		"kind": "face-follow",
		"effectId": "7399495261510257920",
		"name": "跟随运镜",
		"resourceId": "7299426452896748042",
		"packageHash": "fb764400bbf7df913392c701acfdd138",
		"category": "7728",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_range",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_horizontal_shift",
		"secondaryDefault": 0.15,
		"extraControls": [
			{
				"key": "effects_adjust_vertical_shift",
				"defaultValue": 0.3,
			},
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.15,
			},
		],
		"layout": "crowd",
		"choreography": {
			"size": 23220,
			"sha256":
				"a324719a594981b10640413d40104b2ce353a40e50e6ad8dfd53c579eb6e92da",
		},
	},
	{
		"family": "face-prop",
		"kind": "face-follow",
		"effectId": "7399494738933533987",
		"name": "跟随运镜 II",
		"resourceId": "7340954638184616467",
		"packageHash": "fa10d2f4b9ea524f14fc99ff8328be42",
		"category": "7728",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_range",
		"defaultValue": 0,
		"secondarySlider": "effects_adjust_horizontal_shift",
		"secondaryDefault": 0.4,
		"extraControls": [
			{
				"key": "effects_adjust_rotate",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_distortion",
				"defaultValue": 0.8,
			},
		],
		"layout": "tilt",
		"choreography": {
			"size": 18638,
			"sha256":
				"28fff4e5fcfad7b918df2c4afc4e38ffe1ba2abaea18278e83c955bd09075da8",
		},
	},
	{
		"family": "face-prop",
		"kind": "face-follow",
		"effectId": "7399495834502450467",
		"name": "推拉跟随",
		"resourceId": "7380236931893826089",
		"packageHash": "755d346ad79ff4b32ba5c7a984e76340",
		"category": "7728",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_intensity",
		"defaultValue": 0.3,
		"secondarySlider": "effects_adjust_range",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.33,
			},
		],
		"layout": "pulse",
		"choreography": {
			"size": 26035,
			"sha256":
				"6ac6d275f5b48f48724a0b1be9228b887367634b9ed5a1d7fc9a7ac0cb41e94d",
		},
	},
	{
		"family": "face-prop",
		"kind": "face-follow",
		"effectId": "7399494277727784192",
		"name": "摇晃推镜",
		"resourceId": "7311585733976789554",
		"packageHash": "e84772e753fb66838ed1b65ff926790a",
		"category": "7728",
		"vip": true,
		"defaultDurationMs": 3000,
		"requiresMatte": false,
		"slider": "effects_adjust_range",
		"defaultValue": 1,
		"secondarySlider": "effects_adjust_rotate",
		"secondaryDefault": 1,
		"extraControls": [
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.3333333333,
			},
		],
		"shaders": [
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"1d471fb459580b85dcc3becfa2f87f10",
					"shaderGLES",
					"b71aa25bdb766cb07de7f282b08e3ea0.frag",
				],
				"size": 2099,
				"sha256":
					"4efbf59df8446098e65d4b40755ecda0f7beac3c3ce1211fb60804e8b61384cd",
			},
			{
				"segments": [
					"AmazingFeature",
					"Library",
					"ShaderData",
					"3d09a5ba43b9c92ee33d3e14d4d66077",
					"shaderGLES",
					"8143933b9debbf12f8517324dba9ccd0.frag",
				],
				"size": 922,
				"sha256":
					"d810e3d7ebe835479150dcfcb3f4f026fa16f2a05151b806da5cd18122da1221",
			},
		],
		"layout": "push",
		"choreography": {
			"size": 38578,
			"sha256":
				"7414dd0343a107f3bd2a23c48a3776ecc7b4711f3be05a2bbd352a9261dc7f7f",
		},
	},
	...RETIME_PROFILES,
];
