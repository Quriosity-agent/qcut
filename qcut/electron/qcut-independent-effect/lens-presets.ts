import type { PresetControls } from "./animated-presets.js";
import type { LensKind } from "./lens.js";

interface LensPreset extends PresetControls {
	family: "lens";
	kind: LensKind;
	name: string;
	effectId: string;
	resourceId: string;
	packageHash: string;
	category: string;
	vip: boolean;
}
export const LENS_PRESETS: readonly LensPreset[] = [
	{
		"family": "lens",
		"kind": "bubble-lens",
		"name": "泡泡变焦",
		"effectId": "7399494943397432628",
		"resourceId": "7133105682881974821",
		"packageHash": "f2b8c08a6e17899a37bcb2b885142855",
		"category": "7728",
		"defaultDurationMs": 3000,
		"vip": false,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.3333333333,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.8,
	},
	{
		"family": "lens",
		"kind": "hex-lens",
		"name": "六边形变焦",
		"effectId": "7399496021753072931",
		"resourceId": "7145015468447765005",
		"packageHash": "b972e57294e7781f30837d48b39b749f",
		"category": "7728",
		"defaultDurationMs": 3000,
		"vip": true,
		"slider": "effects_adjust_size",
		"defaultValue": 0.5214999914169312,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.7204000353813171,
		"extraControls": [
			{
				"key": "effects_adjust_speed",
				"defaultValue": 0.33,
			},
			{
				"key": "effects_adjust_horizontal_shift",
				"defaultValue": 0.33,
			},
		],
	},
];
