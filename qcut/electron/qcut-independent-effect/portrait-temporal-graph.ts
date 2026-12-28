import { lightScanGraph } from "./portrait-light-scan.js";
import { auraGraph } from "./aura-graph.js";
import { bodyTrailGraph } from "./body-trail.js";
import type { BodyPose } from "./effect-pose.js";
import type { FacePropSample } from "./face-prop-transform.js";
import type { Portrait } from "./portrait-assets.js";
import { portraitEchoTrailGraph } from "./portrait-echo-trail.js";
import { freezeGraph } from "./portrait-freeze.js";
import { paperGraph } from "./portrait-paper.js";
import { phantomGraph } from "./portrait-phantom.js";
import { plumeGraph } from "./portrait-plume.js";
import { rainbowGraph } from "./portrait-rainbow.js";
import { portraitThermalGraph } from "./portrait-thermal.js";

interface TemporalSettings {
	profile: Portrait;
	width: number;
	height: number;
	maskWidth: number;
	maskHeight: number;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
	script: Buffer;
	frameRate: number;
	textures: readonly { width: number; height: number }[];
	readPose?: () => BodyPose | null;
	readFace?: () => FacePropSample | null;
}

export function portraitTemporalGraph({
	profile,
	readPose,
	readFace,
	textures,
	...options
}: TemporalSettings) {
	switch (profile.kind) {
		case "portrait-light-scan":
			return lightScanGraph(options);
		case "portrait-echo-trail":
			return portraitEchoTrailGraph({
				...options,
				layout: profile.layout,
				readFace,
			});
		case "body-trail":
			return bodyTrailGraph({ ...options, profile, readPose });
		case "portrait-freeze":
			return freezeGraph({ ...options, profile });
		case "portrait-plume":
			return plumeGraph({ ...options, profile });
		case "portrait-phantom":
			return phantomGraph({ ...options, profile });
		case "portrait-pass":
			return profile.layout === "paper" ? paperGraph(options) : undefined;
		case "portrait-thermal":
			return portraitThermalGraph({
				...options,
				gradient: profile.images.length > 1,
			});
		case "aura":
			return auraGraph({
				...options,
				noiseWidth: textures[0].width,
				noiseHeight: textures[0].height,
			});
		case "portrait-rainbow":
			return rainbowGraph(options);
		default:
			return undefined;
	}
}
