import type { SkinMaskFrame } from "../qcut-independent-filter/skin-mask-source.js";
import type { FacePropSample } from "./face-prop-transform.js";
import type { PORTRAIT_ERASERS } from "./portrait-eraser-presets.js";
import { eraseForeground } from "./portrait-eraser.js";
import { layerGraph } from "./layer-composition.js";
import { paperLift } from "./portrait-lift.js";

export interface ErasureOptions {
	width: number;
	height: number;
	profile: (typeof PORTRAIT_ERASERS)[number];
	shaders: readonly Buffer[];
	values: readonly (number | undefined)[];
	script: Buffer;
	frameRate: number;
	readFace?: () => FacePropSample | null;
	readMask: () => SkinMaskFrame;
}

export function erasureGraph(options: ErasureOptions) {
	const { width, height, shaders } = options;
	const graph = layerGraph({ width, height });
	const background = eraseForeground({
		graph,
		width,
		height,
		shaders,
		quality: 0.1,
		stretch: 0.1,
	});
	return paperLift({ ...options, graph, background });
}
