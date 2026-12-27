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
	poses = 6,
}: Exposure & { poses?: 6 | 11 }) {
	const result = new Float32Array(poses * 8);
	for (let i = 0; i < poses; i++) {
		const t =
			poses === 6
				? 1 + center + (intensity * i) / 5
				: intensity * (i / 10) + center + 1;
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
		if (poses === 11) {
			// This material subtracts the shift before dividing by zoom. The native
			// camera shifts in source space with a downward Y axis.
			result[start] *= result[start + 2];
			result[start + 1] *= -result[start + 3];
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
	poses = 6,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	bytes: Buffer;
	read: (frame: FrameTime) => Exposure;
	minSamples: number;
	maxSamples: number;
	input?: number;
	poses?: 6 | 11;
}) {
	let source = fragment({ bytes });
	// Match literal reads only. The array declaration uses the pose count as its index.
	const indices = poses === 11 ? "(10|[0-9])" : "([0-5])";
	const count = poses * 2;
	for (const [channel, offset, part] of [
		["positionVec2", 0, "xy"],
		["scaleVec2", 0, "zw"],
		["rotationFloat", 1, "x"],
		["pivotVec2", 1, "yz"],
	] as const) {
		const pattern = new RegExp(
			"u_" + channel + "Vector\\[" + indices + "\\]",
			"g"
		);
		source = source.replace(
			pattern,
			(_, i: string) => "qExposure[" + (Number(i) * 2 + offset) + "]." + part
		);
		if (!source.includes("qExposure[" + (count - 2 + offset) + "]." + part))
			throw new Error("Incomplete camera shutter material.");
	}
	return graph.stage({
		source: source.replace(
			"in vec2 vUv;",
			"in vec2 vUv;\nuniform vec4 qExposure[" + count + "];"
		),
		inputs:
			poses === 11
				? { inputImageTexture: input }
				: { u_inputImageTexture: input },
		uniforms: {
			u_ScreenParams: screenParams({ width, height }),
			...(poses === 11
				? { minSamples, maxSamples, mirrorEdge: 1 }
				: {
						u_minSamples: minSamples,
						u_maxSamples: maxSamples,
						u_dither: 1,
						u_mirrorEdge: 1,
					}),
		},
		samples: [
			{
				name: "qExposure",
				width: 4,
				count,
				sample: (f) => sampleShutter({ ...read(f), poses }),
			},
		],
	});
}
