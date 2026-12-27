import { strobeGraph } from "./portrait-strobe.js";
import { liquidGlitchGraph } from "./portrait-liquid-glitch.js";
import { flowGraph } from "./portrait-flow.js";
import { vortexGraph } from "./portrait-vortex.js";
import type { Portrait } from "./portrait-assets.js";
import { dashGraph } from "./portrait-dash.js";
import { liquidGraph } from "./portrait-liquid.js";
import type { LiquidSettings } from "./portrait-liquid-motion.js";
import { oilGraph } from "./portrait-oil.js";
import { shadowGraph } from "./portrait-shadow.js";
import type { ShadowOptions } from "./portrait-shadow-motion.js";
import { voltageGraph } from "./portrait-voltage.js";

import { portraitDust } from "./portrait-dust.js";
export function portraitMatteGraph(
	options: ShadowOptions &
		LiquidSettings & {
			kind: Portrait["kind"];
			shaders: readonly Buffer[];
		}
) {
	switch (options.kind) {
		case "portrait-dust":
			return portraitDust(options);
		case "portrait-strobe":
			return strobeGraph(options);
		case "portrait-liquid-glitch":
			return liquidGlitchGraph(options);
		case "portrait-flow":
			return flowGraph(options);
		case "portrait-vortex":
			return vortexGraph(options);
		case "portrait-shadow":
			return shadowGraph(options);
		case "portrait-dash":
			return dashGraph(options);
		case "portrait-liquid":
			return liquidGraph(options);
		case "portrait-oil":
			return oilGraph(options);
		case "portrait-voltage":
			return voltageGraph(options);
		default:
			return undefined;
	}
}
