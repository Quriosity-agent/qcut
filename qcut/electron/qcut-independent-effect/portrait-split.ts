import { breakoutGraph } from "./portrait-breakout.js";
import { trailGraph } from "./portrait-trails.js";
import { halftoneGraph } from "./portrait-halftone.js";
import { glowDoubleGraph } from "./portrait-glow-double.js";
import { driftGraph } from "./portrait-drift.js";
import type { PORTRAIT_SPLITS } from "./portrait-split-presets.js";
import type { PortraitPassOptions } from "./portrait-pass.js";
export function splitGraph(
	options: PortraitPassOptions & {
		script: Buffer;
		profile: (typeof PORTRAIT_SPLITS)[number];
	}
) {
	if (options.profile.layout === "breakout") return breakoutGraph(options);
	if (options.profile.layout === "trails") return trailGraph(options);
	if (options.profile.layout === "halftone") return halftoneGraph(options);
	return options.profile.layout === "glow"
		? glowDoubleGraph(options)
		: driftGraph(options);
}
