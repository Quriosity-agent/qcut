import { layerGraph } from "./layer-composition.js";
import type { LayerSession } from "./layer-session.js";
import { ease } from "./seek-keyframes.js";
import { seekFaceTime } from "./seek-face.js";
import { fragment, materialStages } from "./seek-graph.js";

export function spinEnvelope({
	seconds,
	duration,
	speed,
	reverse,
	rotation,
}: {
	seconds: number;
	duration: number;
	speed: number;
	reverse: boolean;
	rotation: boolean;
}) {
	const span = Math.max(3, (200_000 + Math.round(duration * 1e6)) / 1e6) - 0.2;
	const rate = speed < 0.01 ? 0 : 0.5 + 1.5 * speed;
	const t = Math.min(1, (rate * seekFaceTime({ seconds })) / span);
	return (
		1 -
		ease({
			segment: { x1: 0, y1: 0, x2: rotation ? 0.58 : 0.1, y2: 1 },
			progress: reverse ? 1 - t : t,
		})
	);
}

export function glareSpinGraph({
	width,
	height,
	values,
	data,
}: Pick<LayerSession, "width" | "height" | "values" | "data">) {
	const [
		rotate = 1,
		size = 0.5,
		range = 0.7,
		filter = 0.4,
		speed = 0.5,
		shift = 0.33,
	] = values;
	const graph = layerGraph({ width, height });
	const [radial, sweep] = materialStages({ data });
	const program = (bytes: Buffer) =>
		fragment({ bytes, replace: { progressIntensity: "qClock.x" } });
	const canvas = { baseTexWidth: width, baseTexHeight: height };
	const clock = ({
		seconds,
		duration,
		rotation,
	}: {
		seconds: number;
		duration: number;
		rotation: boolean;
	}) => [
		spinEnvelope({ seconds, duration, speed, reverse: shift > 0.5, rotation }),
	];
	const source = program(radial);
	const zoom = ({ input }: { input: number }) =>
		graph.stage({
			source,
			inputs: { inputImageTexture: input },
			uniforms: {
				...canvas,
				factor: size * 40,
				expand: 0,
				centerX: 0.496314496,
				centerY: 0.49140048,
				sampleCount: 16,
				alpha: 1,
			},
			clock: ({ seconds, duration }) =>
				clock({ seconds, duration, rotation: false }),
		});
	const rotated = graph.stage({
		source: program(sweep),
		inputs: { inputImageTexture: zoom({ input: 0 }), filterTexture: -1 },
		uniforms: {
			...canvas,
			intensity: 1,
			stepValue: (1 - range) * 5,
			sampleCount: 240,
			factor: (rotate - 0.5) * 9,
			filterIntensity: filter,
		},
		clock: ({ seconds, duration }) =>
			clock({ seconds, duration, rotation: true }),
	});
	zoom({ input: rotated });
	return graph;
}
