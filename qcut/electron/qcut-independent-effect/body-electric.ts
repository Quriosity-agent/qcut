import type { BodyPose } from "./effect-pose.js";
import { seekSeconds } from "./effect-clock.js";
import { layerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import type { BODY_ELECTRICS } from "./body-electric-presets.js";

type Electric = (typeof BODY_ELECTRICS)[number];

type ElectricSettings = {
	profile: Electric;
	values: readonly (number | undefined)[];
};
function expansionRate({ profile, values }: ElectricSettings) {
	return 0.1 + 0.8 * (values[4] ?? profile.extraControls[2].defaultValue);
}

export function electricFinished({
	profile,
	values,
	width,
	height,
}: ElectricSettings & { width: number; height: number }) {
	const rate = expansionRate({ profile, values });
	// Pose coordinates can be as far as ±3. Include both wave perturbations and the outer band.
	const vertical = height / width / 1.5;
	const maxDistance = Math.hypot(4.03, 4.06 * vertical + 0.2) + 0.2;
	return ({ seconds }: { seconds: number }) =>
		seekSeconds({ seconds }) * rate > maxDistance;
}

export function electricMotion({
	width,
	height,
	speed,
}: {
	width: number;
	height: number;
	speed: number;
}) {
	const aspect = width / height;
	const history = Array.from({ length: 3 }, () => ({ x: 0, y: 0 }));
	let x = 0.5,
		y = 0,
		slot = 0,
		radius = 0;
	let center = [x, y];
	let lastX = 0,
		lastY = 0;
	return {
		update({ seconds, pose }: { seconds: number; pose: BodyPose | null }) {
			radius = seekSeconds({ seconds }) * speed;
			const neck = pose?.points[1];
			if (neck) {
				if (neck.score > 0.5) history[slot] = neck;
				if (lastX !== neck.x || lastY !== neck.y) {
					lastX = neck.x;
					lastY = neck.y;
					// The animation weights fixed slots, including the first two partial samples.
					const [a, b, c] = history;
					x = 0.1 * a.x + 0.3 * b.x + 0.6 * c.x;
					y = 0.2 * a.y + 0.3 * b.y + 0.5 * c.y;
				}
				center =
					aspect <= 1 ? [x + 0.03, (y - 0.06) / aspect / 1.5] : [x, y - 0.2];
			}
			slot = (slot + 1) % 3;
		},
		clock: () => [radius, ...center],
	};
}
export function bodyElectricGraph({
	profile,
	width,
	height,
	values,
	shaders,
	readPose,
}: {
	profile: Electric;
	width: number;
	height: number;
	shaders: readonly Buffer[];
	values: readonly (number | undefined)[];
	readPose?: () => BodyPose | null;
}) {
	if (!readPose) throw new Error("Missing skeleton worker.");
	const [
		size = profile.defaultValue,
		range = profile.secondaryDefault,
		distortion = profile.extraControls[0].defaultValue,
		color = profile.extraControls[1].defaultValue,
	] = values;
	const motion = electricMotion({
		width,
		height,
		speed: expansionRate({ profile, values }),
	});
	const graph = layerGraph({ width, height });
	const ring = graph.stage({
		source: fragment({
			bytes: shaders[0],
			replace: { radius: "qClock.x" },
		}).replace(/(paintCircle\s*\(\s*uv,\s*)center\b/g, "$1qClock.yz"),
		inputs: { u_albedo: 0, maskTexture: -1 },
		uniforms: {
			size: 0.02 + 0.08 * range,
			radio: width / height,
			In_size: 0.008 * size,
			lineColor:
				color === 0 ? [0.9176, 0.902, 0.8627] : [0.3569, 0.651, 0.9294],
			hue: color,
		},
		clock: motion.clock,
	});
	graph.stage({
		source: fragment({ bytes: shaders[1] }),
		inputs: { inputImageTexture: ring, BaseInput: 0, maskTexture: -1 },
		uniforms: { u_distort: distortion * 0.55 },
	});
	return {
		...graph,
		indices: () => [],
		update: ({ seconds }: { seconds: number }) =>
			motion.update({ seconds, pose: readPose() }),
	};
}
