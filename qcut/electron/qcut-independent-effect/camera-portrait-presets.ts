import { PORTRAIT_BETAMAX } from "./portrait-betamax-presets.js";
import { PORTRAIT_BOKEH } from "./portrait-bokeh-presets.js";
import { PORTRAIT_C300 } from "./portrait-c300-presets.js";
import { PORTRAIT_CLARITY } from "./portrait-clarity-presets.js";
import { PORTRAIT_NINETIES } from "./portrait-nineties-presets.js";
import { PORTRAIT_VHS } from "./portrait-vhs-presets.js";

export const CAMERA_PORTRAITS = [
	...PORTRAIT_BETAMAX,
	...PORTRAIT_BOKEH,
	...PORTRAIT_C300,
	...PORTRAIT_CLARITY,
	...PORTRAIT_NINETIES,
	...PORTRAIT_VHS,
] as const;
