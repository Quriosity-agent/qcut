import type { PresetControls } from "./animated-presets.js";
import type { FocusKind } from "./focus.js";
import type { TemporalKind } from "./temporal.js";

type ProceduralPreset = PresetControls & {
	name: string;
	effectId: string;
	resourceId: string;
	packageHash: string;
	category: string;
	vip: boolean;
} & (
		| { family: "focus"; kind: FocusKind }
		| { family: "projector"; kind: "projector" }
		| { family: "temporal"; kind: TemporalKind }
	);

export const PROCEDURAL_PRESETS: readonly ProceduralPreset[] = [
	{
		"family": "focus",
		"kind": "focus-in",
		"name": "变清晰 II",
		"effectId": "7399495644261403938",
		"resourceId": "6948352810895282724",
		"packageHash": "b14d636f2347af67562b5a511adfdb5a",
		"category": "7728",
		"defaultDurationMs": 3000,
		"vip": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_blur",
		"secondaryDefault": 0.5,
	},
	{
		"family": "focus",
		"kind": "heartbeat",
		"name": "心跳",
		"effectId": "7399492256635374883",
		"resourceId": "6723068356821258764",
		"packageHash": "0cdf68c0aff01c1120368785dd381bc8",
		"category": "7730",
		"defaultDurationMs": 3000,
		"vip": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
	},
	{
		"family": "projector",
		"kind": "projector",
		"name": "放映机抖动",
		"effectId": "7399497284783721763",
		"resourceId": "6771320983065203213",
		"packageHash": "18509c37d282f9a25fd066d598dedee9",
		"category": "7731",
		"defaultDurationMs": 3000,
		"vip": false,
		"slider": "effects_adjust_range",
		"defaultValue": 0.25,
	},
	{
		"family": "temporal",
		"kind": "echo",
		"name": "幻影",
		"effectId": "7399494543902657826",
		"resourceId": "6723059630676644364",
		"packageHash": "e99e9785b8e1f4f5ae3b6861076e3c46",
		"category": "7730",
		"defaultDurationMs": 3000,
		"vip": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 1,
	},
	{
		"family": "temporal",
		"kind": "echo-ii",
		"name": "幻影 II",
		"effectId": "7399497189761895680",
		"resourceId": "6898958754792870413",
		"packageHash": "339dad7ddac097401b11d7ff90ae8dec",
		"category": "7730",
		"defaultDurationMs": 3000,
		"vip": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 1,
	},
	{
		"family": "temporal",
		"kind": "haze",
		"name": "迷离",
		"effectId": "7399492123436928308",
		"resourceId": "6706773549362713095",
		"packageHash": "c051ad016ff06ce8f70354f6855ab4bc",
		"category": "7730",
		"defaultDurationMs": 3000,
		"vip": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 1,
	},
	{
		"family": "temporal",
		"kind": "stall",
		"name": "卡机",
		"effectId": "7399495615782161699",
		"resourceId": "7046676785693463071",
		"packageHash": "53e5bf16603003e2f653b2db37fc4648",
		"category": "7730",
		"defaultDurationMs": 3000,
		"vip": true,
		"slider": "effects_adjust_size",
		"defaultValue": 0,
		"secondarySlider": "effects_adjust_speed",
		"secondaryDefault": 0.33,
	},
];
