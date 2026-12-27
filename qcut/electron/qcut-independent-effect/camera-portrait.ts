import type { FacePropSample } from "./face-prop-transform.js";
import type { LayerGraph } from "./layer-composition.js";
import type { Portrait } from "./portrait-assets.js";
import { bokehGraph } from "./portrait-bokeh.js";
import { c300Graph } from "./portrait-c300.js";
import { clarityGraph } from "./portrait-clarity.js";
import { ninetiesGraph } from "./portrait-nineties.js";
import { vhsCameraGraph } from "./portrait-vhs.js";

interface CameraGraph extends LayerGraph {
	indices?: (stamp: { seconds: number }) => number[];
}

export function cameraPortrait({
	profile,
	...options
}: {
	profile: Portrait;
	width: number;
	height: number;
	frameRate: number;
	shaders: readonly Buffer[];
	script: Buffer;
	values: readonly (number | undefined)[];
	readFace?: () => FacePropSample | null;
}): CameraGraph | undefined {
	switch (profile.kind) {
		case "portrait-bokeh":
			return bokehGraph(options);
		case "portrait-c300":
			return c300Graph(options);
		case "portrait-clarity":
			return clarityGraph(options);
		case "portrait-nineties":
			return ninetiesGraph(options);
		case "portrait-vhs":
			return vhsCameraGraph(options);
		default:
			return undefined;
	}
}
