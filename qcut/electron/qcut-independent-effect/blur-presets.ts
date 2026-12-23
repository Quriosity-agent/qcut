import type { PresetControls } from "./animated-presets.js";
import type { DirectionalBlurKind } from "./directional-blur.js";
interface BlurPreset extends PresetControls {
	family: "blur";
	kind: DirectionalBlurKind;
	name: string;
	effectId: string;
	resourceId: string;
	packageHash: string;
	category: string;
}
export const BLUR_PRESETS: readonly BlurPreset[] = [
	{
		"family": "blur",
		"kind": "vertical-blur",
		"name": "纵向模糊",
		"effectId": "7399493463248489763",
		"resourceId": "6716684911840858628",
		"packageHash": "ad65a8717a75208aaa742e099b91a881",
		"category": "7728",
		"defaultDurationMs": 3000,
		"slider": "effects_adjust_blur",
		"defaultValue": 0.5,
	},
	{
		"family": "blur",
		"kind": "slant-blur",
		"name": "斜向模糊",
		"effectId": "7399495326522002728",
		"resourceId": "6871185301071467015",
		"packageHash": "d4f24af2bb9cead1794c72c6ac2cfbb3",
		"category": "7728",
		"defaultDurationMs": 3000,
		"slider": "effects_adjust_blur",
		"defaultValue": 0.5,
		"secondarySlider": "effects_adjust_rotate",
		"secondaryDefault": 0.25,
	},
	{
		"family": "blur",
		"kind": "blur-open",
		"name": "模糊开幕",
		"effectId": "7399496285868363042",
		"resourceId": "6758752103092457991",
		"packageHash": "e8d119dacd44ec26907181a832f14205",
		"category": "7728",
		"defaultDurationMs": 3000,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_blur",
		"secondaryDefault": 0.25,
	},
	{
		"family": "blur",
		"kind": "blur-close",
		"name": "模糊闭幕",
		"effectId": "7399494929732341007",
		"resourceId": "6821460725517521416",
		"packageHash": "98ce2717aafbf7f2c7ad834baa0d69e2",
		"category": "7728",
		"defaultDurationMs": 3000,
		"slider": "effects_adjust_speed",
		"defaultValue": 0.33,
		"secondarySlider": "effects_adjust_blur",
		"secondaryDefault": 0.25,
	},
	{
		"family": "blur",
		"kind": "motion-blur",
		"name": "动感模糊",
		"effectId": "7399491568404663552",
		"resourceId": "7009120603055591943",
		"packageHash": "a9da50ee42b1292a4d17362958762aaa",
		"category": "7728",
		"defaultDurationMs": 3000,
		"slider": "effects_adjust_horizontal_shift",
		"defaultValue": 0.7,
		"secondarySlider": "effects_adjust_intensity",
		"secondaryDefault": 0.85,
	},
];
