import type { PresetControls } from "./animated-presets.js";
import type { SweepKind } from "./sweep.js";

interface SweepPreset extends PresetControls {
	family: "sweep";
	kind: SweepKind;
	name: string;
	effectId: string;
	resourceId: string;
	packageHash: string;
	category: string;
	vip: boolean;
}
export const SWEEP_PRESETS: readonly SweepPreset[] = [
	{
		"family": "sweep",
		"kind": "ad-camera",
		"name": "广告运镜",
		"effectId": "7435897594078827034",
		"resourceId": "7435897594078827034",
		"packageHash": "6003cb85205bfa86f67ffa3a7e8a8b6d",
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
		"family": "sweep",
		"kind": "rewind-view",
		"name": "回倒运镜",
		"effectId": "7544007327444307224",
		"resourceId": "7544007327444307224",
		"packageHash": "a2b85314fb905ba36035319927bd521e",
		"category": "7730",
		"defaultDurationMs": 3000,
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33333333333333,
	},
];
