import type { MotionKind } from "./motion.js";
import type { ShutterKind } from "./shutter.js";
import type { EdgeKind } from "./edge.js";
import type { PresetControls } from "./animated-presets.js";
type Preset = PresetControls & {
	name: string;
	effectId: string;
	resourceId: string;
	packageHash: string;
	category: string;
} & (
		| { family: "motion"; kind: MotionKind }
		| { family: "shutter"; kind: ShutterKind }
		| { family: "edge"; kind: EdgeKind }
	);
export const MOTION_PRESETS: readonly Preset[] = [
	{
		"family": "motion",
		"kind": "ghost-zoom",
		"name": "灵魂出窍",
		"effectId": "7399496594908908840",
		"resourceId": "6706773500784284172",
		"packageHash": "bd5cd086e45f26007c6e475efb5eef7d",
		"category": "7730",
		"defaultDurationMs": 1000,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_range",
		"secondaryDefault": 1,
	},
	{
		"family": "motion",
		"kind": "chromatic-zoom",
		"name": "色差放大",
		"effectId": "7399495514821119247",
		"resourceId": "6883360769992299016",
		"packageHash": "5af7bdfd3eee3a69c839e037f64b5f6e",
		"category": "7730",
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_size",
		"secondaryDefault": 0.33,
	},
	{
		"family": "motion",
		"kind": "swing",
		"name": "摇摆",
		"effectId": "7399494582603468066",
		"resourceId": "6709706542674874888",
		"packageHash": "ec65c9286cf8ba8777b70ddc30d523d7",
		"category": "7730",
		"slider": "effects_adjust_speed",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_range",
		"secondaryDefault": 0.5,
	},
	{
		"family": "motion",
		"kind": "vertical-roll",
		"name": "卷动",
		"effectId": "7399492333038882048",
		"resourceId": "6719657168292811278",
		"packageHash": "23d61a2eb5f221295c613d0eba644c11",
		"category": "7730",
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
	},
	{
		"family": "shutter",
		"kind": "horizontal-open",
		"name": "开幕",
		"effectId": "7399496992109497615",
		"resourceId": "6706773534074491403",
		"packageHash": "52c04b4d1e5cb3a0ab81980399524181",
		"category": "7728",
		"defaultDurationMs": 2500,
		"slider": "",
		"defaultValue": 0.5,
	},
	{
		"family": "shutter",
		"kind": "vertical-open",
		"name": "开幕  II",
		"effectId": "7399493162235923746",
		"resourceId": "6708899027976458760",
		"packageHash": "28d937361074542bd52066730925109a",
		"category": "7728",
		"slider": "",
		"defaultValue": 0.5,
	},
	{
		"family": "shutter",
		"kind": "horizontal-close",
		"name": "闭幕",
		"effectId": "7399491701036862755",
		"resourceId": "6725685146323784205",
		"packageHash": "0d9049c7d6e6412f486e9ded66c3291e",
		"category": "7728",
		"defaultDurationMs": 2500,
		"slider": "",
		"defaultValue": 0.5,
	},
	{
		"family": "shutter",
		"kind": "vertical-close",
		"name": "闭幕 II",
		"effectId": "7399494127676673332",
		"resourceId": "6729065630013592067",
		"packageHash": "002d7a0454f348fab848461eff60ef6d",
		"category": "7728",
		"defaultDurationMs": 2800,
		"slider": "",
		"defaultValue": 0.5,
	},
	{
		"family": "edge",
		"kind": "edge-fluorescence",
		"name": "边缘荧光",
		"effectId": "7399491303303662883",
		"resourceId": "6903064458008990215",
		"packageHash": "d57325660e31acfbfbaaa7fedc84631d",
		"category": "7730",
		"slider": "effects_adjust_intensity",
		"defaultValue": 1,
	},
	{
		"family": "edge",
		"kind": "edge-tint",
		"name": "边缘加色 III",
		"effectId": "7399491849217428788",
		"resourceId": "6901190770473046535",
		"packageHash": "eed07cff96a12f1ee3f11452167283e9",
		"category": "7730",
		"slider": "effects_adjust_intensity",
		"defaultValue": 1,
	},
];
