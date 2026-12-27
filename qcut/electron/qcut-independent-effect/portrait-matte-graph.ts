import type { Portrait } from "./portrait-assets.js";
import { dashGraph } from "./portrait-dash.js";
import { liquidGraph } from "./portrait-liquid.js";
import type { LiquidSettings } from "./portrait-liquid-motion.js";
import { oilGraph } from "./portrait-oil.js";
import { shadowGraph } from "./portrait-shadow.js";
import type { ShadowOptions } from "./portrait-shadow-motion.js";
import { voltageGraph } from "./portrait-voltage.js";

export function portraitMatteGraph(
	options: ShadowOptions &
		LiquidSettings & {
			kind: Portrait["kind"];
			shaders: readonly Buffer[];
		}
) {
	switch (options.kind) {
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
