import type { PresetControls } from "./animated-presets.js";
import type { PulseKind } from "./pulse.js";

interface PulsePreset extends PresetControls {
	family: "pulse";
	kind: PulseKind;
	name: string;
	effectId: string;
	resourceId: string;
	packageHash: string;
	category: string;
	vip: boolean;
}
export const PULSE_PRESETS: readonly PulsePreset[] = [
	{
		"family": "pulse",
		"kind": "shake-flash",
		"name": "震动屏闪",
		"effectId": "7399493027170880808",
		"resourceId": "7171697545154925069",
		"packageHash": "f1654b930e910521cf246a9f378672ab",
		"category": "39654",
		"defaultDurationMs": 3000,
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.3,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.7,
		"extraControls": [
			{
				"key": "effects_adjust_luminance",
				"defaultValue": 0.5,
			},
			{
				"key": "effects_adjust_range",
				"defaultValue": 0.7,
			},
		],
	},
	{
		"family": "pulse",
		"kind": "vertical-pulse",
		"name": "纵向跳动",
		"effectId": "7399493609952791848",
		"resourceId": "7190200556692967995",
		"packageHash": "88875c82eb9032eba1f8f6f2c1f3180e",
		"category": "7730",
		"defaultDurationMs": 3000,
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_blur",
		"secondaryDefault": 1,
		"extraControls": [
			{
				"key": "effects_adjust_intensity",
				"defaultValue": 1,
			},
			{
				"key": "effects_adjust_vertical_chromatic",
				"defaultValue": 1,
			},
		],
	},
];
