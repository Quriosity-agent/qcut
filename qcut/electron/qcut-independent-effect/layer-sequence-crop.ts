import type { FrameTime, LayerGraph } from "./layer-composition.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

interface SequenceCrop {
	graph: LayerGraph;
	bytes: Buffer;
	width: number;
	height: number;
	input: number;
	dimension: number;
	sourceHeight?: number;
	edgeType: number;
	pose: {
		x: number;
		y: number;
		pivotX: number;
		pivotY: number;
		scale: number;
		angle?: number;
	};
	opacity?: number | ((stamp: FrameTime) => number);
}

export function sequenceCrop({
	graph,
	bytes,
	width,
	height,
	input,
	dimension,
	sourceHeight = dimension,
	edgeType,
	pose,
	opacity = 1,
}: SequenceCrop) {
	const animated = typeof opacity === "function";
	return graph.stage({
		source: fragment({
			bytes,
			replace: animated ? { u_opacity: "qClock.x" } : undefined,
		}),
		inputs: { u_seqTexture: input },
		uniforms: {
			u_yFlip: 1,
			u_convertAlpha: 0,
			u_ScreenParams: screenParams({ width, height }),
			u_scale: [pose.scale, pose.scale],
			u_rotation: ((pose.angle ?? 0) * Math.PI) / 180,
			u_position: [Math.fround(pose.x) - 0.5, Math.fround(pose.y) - 0.5],
			u_pivot: [Math.fround(pose.pivotX) - 0.5, Math.fround(pose.pivotY) - 0.5],
			u_seqTexSize: [dimension, sourceHeight],
			u_cropType: 1,
			u_edgeType: edgeType,
			...(animated ? {} : { u_opacity: opacity }),
		},
		clock: animated ? (f) => [opacity(f)] : undefined,
	});
}
