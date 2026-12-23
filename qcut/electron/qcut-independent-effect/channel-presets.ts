import type { PresetControls } from "./animated-presets.js";
import type { ChannelKind } from "./channel.js";

interface ChannelPreset extends PresetControls {
	family: "channel";
	kind: ChannelKind;
	name: string;
	effectId: string;
	resourceId: string;
	packageHash: string;
	category: string;
	vip: boolean;
}
export const CHANNEL_PRESETS: readonly ChannelPreset[] = [
	{
		"family": "channel",
		"kind": "rgb-jolt",
		"name": "抖动",
		"effectId": "7399495765409746216",
		"resourceId": "6706773500796867084",
		"packageHash": "42112d384ec900b128be844abd220835",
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
				"defaultValue": 0.75,
			},
		],
	},
	{
		"family": "channel",
		"kind": "screen-wave",
		"name": "屏幕律动",
		"effectId": "7399496718066175266",
		"resourceId": "7119437097697546782",
		"packageHash": "b434258f81506899452f142859b22c42",
		"category": "39539",
		"defaultDurationMs": 3000,
		"vip": true,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.6,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.6,
		"extraControls": [
			{
				"key": "effects_adjust_size",
				"defaultValue": 0.3333,
			},
		],
	},
	{
		"family": "channel",
		"kind": "grain",
		"name": "噪点",
		"effectId": "7399496172961910068",
		"resourceId": "6706773498510971404",
		"packageHash": "d80cce4ce2aaebaa6b20525ced60717a",
		"category": "7728",
		"defaultDurationMs": 3000,
		"vip": false,
		"slider": "effects_adjust_noise",
		"defaultValue": 0.5,
	},
	{
		"family": "channel",
		"kind": "radial-fringe",
		"name": "色差放射",
		"effectId": "7399490719808851240",
		"resourceId": "6716422405511713287",
		"packageHash": "1bdd67a8136bd91a79ad64c53b155c29",
		"category": "7731",
		"defaultDurationMs": 3000,
		"vip": false,
		"slider": "effects_adjust_blur",
		"defaultValue": 0.25,
		"secondarySlider": "effects_adjust_horizontal_chromatic",
		"secondaryDefault": 0.55,
	},
	{
		"family": "channel",
		"kind": "turbulent-flash",
		"name": "闪黑II",
		"effectId": "7399493910478753064",
		"resourceId": "7221377929467400765",
		"packageHash": "976bd106e043bc6c48237f593c5a20f6",
		"category": "7730",
		"defaultDurationMs": 3000,
		"vip": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.8,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.2,
		"extraControls": [
			{
				"key": "effects_adjust_size",
				"defaultValue": 0.25,
			},
			{
				"key": "effects_adjust_distortion",
				"defaultValue": 0.4,
			},
		],
	},
	{
		"family": "channel",
		"kind": "soft-blur",
		"name": "模糊",
		"effectId": "7399495140399746304",
		"resourceId": "6739752823140913675",
		"packageHash": "043974aef672ff2c79dd0a1a67bf3d05",
		"category": "7728",
		"defaultDurationMs": 3000,
		"vip": false,
		"slider": "effects_adjust_blur",
		"defaultValue": 0.5,
	},
	{
		"family": "channel",
		"kind": "scan-glitch",
		"name": "毛刺",
		"effectId": "7399494977253838120",
		"resourceId": "6709706457543086605",
		"packageHash": "a2d2115dfafd541e34ba2cc6c65bc87d",
		"category": "7730",
		"defaultDurationMs": 3000,
		"vip": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 1,
		"extraControls": [
			{
				"key": "effects_adjust_horizontal_chromatic",
				"defaultValue": 0.75,
			},
			{
				"key": "effects_adjust_vertical_chromatic",
				"defaultValue": 0.5,
			},
		],
	},
];
