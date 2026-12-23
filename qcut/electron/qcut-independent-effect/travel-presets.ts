import type { PresetControls } from "./animated-presets.js";
import type { TravelKind } from "./travel.js";
interface TravelPreset extends PresetControls {
	family: "travel";
	kind: TravelKind;
	name: string;
	effectId: string;
	resourceId: string;
	packageHash: string;
	category: string;
	vip: boolean;
}
export const TRAVEL_PRESETS: readonly TravelPreset[] = [
	{
		"family": "travel",
		"kind": "handheld",
		"name": "手持运镜",
		"effectId": "7434412782293881382",
		"resourceId": "7434412782293881382",
		"packageHash": "e83d397fd1b2c5fc0a3099a9a535c493",
		"category": "7728",
		"defaultDurationMs": 3000,
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
	},
	{
		"family": "travel",
		"kind": "impact-push",
		"name": "冲击推拉",
		"effectId": "7541289820232895769",
		"resourceId": "7541289820232895769",
		"packageHash": "b1f85bbc45cce80f7f573ad95dd391e7",
		"category": "7730",
		"defaultDurationMs": 3000,
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
	},
	{
		"family": "travel",
		"kind": "ramp-view",
		"name": "变速运镜",
		"effectId": "7522672139854581054",
		"resourceId": "7522672139854581054",
		"packageHash": "9021acd2827c81501c24c0272deaf23b",
		"category": "7728",
		"defaultDurationMs": 3000,
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
	},
	{
		"family": "travel",
		"kind": "camera-zoom",
		"name": "缩放运镜",
		"effectId": "7436273714733257253",
		"resourceId": "7436273714733257253",
		"packageHash": "cd385576887865cd23acfbad20a95440",
		"category": "7730",
		"defaultDurationMs": 3000,
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0,
		"extraControls": [
			{
				"key": "effects_adjust_horizontal_shift",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_vertical_shift",
				"defaultValue": 0.5,
			},
		],
	},
	{
		family: "travel",
		kind: "radial-push",
		name: "推近推远",
		effectId: "7434055685572137523",
		resourceId: "7434055685572137523",
		packageHash: "f05a7c37646e0451a39a8aabe89d5f3d",
		category: "7730",
		defaultDurationMs: 3000,
		vip: true,
		slider: "effects_adjust_speed",
		defaultValue: 0.33333333333333,
	},
];
