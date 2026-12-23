import type { PresetControls } from "./animated-presets.js";
import type { SignalKind } from "./signal.js";

interface SignalPreset extends PresetControls {
	family: "signal";
	kind: SignalKind;
	name: string;
	effectId: string;
	resourceId: string;
	packageHash: string;
	category: string;
	vip: boolean;
}
export const SIGNAL_PRESETS: readonly SignalPreset[] = [
	{
		"family": "signal",
		"kind": "ripple-rgb",
		"name": "波纹色差",
		"effectId": "7399493860205825295",
		"resourceId": "6709347834690277892",
		"packageHash": "46c95eed4868124d67183166e82bfae5",
		"category": "39654",
		"defaultDurationMs": 3000,
		"vip": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 1,
		"extraControls": [
			{
				"key": "effects_adjust_horizontal_chromatic",
				"defaultValue": 0.6,
			},
		],
	},
	{
		"family": "signal",
		"kind": "band-split",
		"name": "视频分割",
		"effectId": "7399492128189041920",
		"resourceId": "6729023693739004419",
		"packageHash": "839b2e7d602e66a014d314ea643cc3d4",
		"category": "7730",
		"defaultDurationMs": 3000,
		"vip": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.5,
		"extraControls": [
			{
				"key": "effects_adjust_horizontal_chromatic",
				"defaultValue": 0.67,
			},
		],
	},
	{
		"family": "signal",
		"kind": "analog-70",
		"name": "70s",
		"effectId": "7399491015427624207",
		"resourceId": "6706773500792689165",
		"packageHash": "ad5f807d91dccfa66d2b26d30d4e0d1b",
		"category": "7730",
		"defaultDurationMs": 3000,
		"vip": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
	},
	{
		"family": "signal",
		"kind": "neon-glitch",
		"name": "幻彩故障",
		"effectId": "7399495067230145827",
		"resourceId": "6912383907191067149",
		"packageHash": "f514a50a4d1a565ab8538d8e7cdc7ef8",
		"category": "7730",
		"defaultDurationMs": 3000,
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
	},
	{
		"family": "signal",
		"kind": "edge-glitch",
		"name": "边缘glitch",
		"effectId": "7399497207369452840",
		"resourceId": "6777238992816443912",
		"packageHash": "3097140c7944b8af5e7a0a1a8ffa16f9",
		"category": "7730",
		"defaultDurationMs": 3000,
		"vip": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_horizontal_chromatic",
		"secondaryDefault": 0.75,
		"extraControls": [
			{
				"key": "effects_adjust_vertical_chromatic",
				"defaultValue": 0.5,
			},
		],
	},
];
