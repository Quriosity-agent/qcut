import type { FrameTime, LayerGraph } from "./layer-composition.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

export interface CameraSample {
	x: number;
	y: number;
	scaleX: number;
	scaleY: number;
	rotation: number;
}

interface Exposure {
	previous: CameraSample;
	current: CameraSample;
	anchorX: number;
	anchorY: number;
	intensity: number;
	center: number;
}

export function sampleShutter({
	previous,
	current,
	anchorX,
	anchorY,
	intensity,
	center,
}: Exposure) {
	const result = new Float32Array(48);
	for (let i = 0; i < 6; i++) {
		const t = 1 + center + (intensity * i) / 5;
		const start = 8 * i;
		for (const [j, key] of (
			["x", "y", "scaleX", "scaleY", "rotation"] as const
		).entries()) {
			const a = previous[key],
				b = current[key];
			result[start + j] =
				j === 4
					? a * (1 - t) + b * t
					: Math.fround(a * (1 - t)) + Math.fround(b * t);
		}
		result[start + 5] = anchorX;
		result[start + 6] = anchorY;
	}
	return result;
}

export function cameraShutter({
	graph,
	width,
	height,
	bytes,
	read,
	minSamples,
	maxSamples,
	input = 0,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	bytes: Buffer;
	read: (frame: FrameTime) => Exposure;
	minSamples: number;
	maxSamples: number;
	input?: number;
}) {
	let source = fragment({ bytes });
	// Six exposure samples each carry translation, non-uniform scale, roll and pivot.
	for (const [channel, offset, part] of [
		["positionVec2", 0, "xy"],
		["scaleVec2", 0, "zw"],
		["rotationFloat", 1, "x"],
		["pivotVec2", 1, "yz"],
	] as const) {
		const pattern = new RegExp("u_" + channel + "Vector\\[([0-5])\\]", "g");
		source = source.replace(
			pattern,
			(_, i: string) => "qExposure[" + (Number(i) * 2 + offset) + "]." + part
		);
		if (!source.includes("qExposure[" + (10 + offset) + "]." + part))
			throw new Error("Incomplete camera shutter material.");
	}
	return graph.stage({
		source: source.replace(
			"in vec2 vUv;",
			"in vec2 vUv;\nuniform vec4 qExposure[12];"
		),
		inputs: { u_inputImageTexture: input },
		uniforms: {
			u_ScreenParams: screenParams({ width, height }),
			u_minSamples: minSamples,
			u_maxSamples: maxSamples,
			u_dither: 1,
			u_mirrorEdge: 1,
		},
		samples: [
			{
				name: "qExposure",
				width: 4,
				count: 12,
				sample: (f) => sampleShutter(read(f)),
			},
		],
	});
}
