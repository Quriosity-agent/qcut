import { layerGraph, type Pose } from "./layer-composition.js";
import { layerLayout } from "./layer-layout.js";
import { imageIndex, layerElapsed, layerSpeed } from "./layer-session.js";
import type { FACE_CARDS } from "./face-card-presets.js";
import type { FacePropSample } from "./face-prop-transform.js";

interface Options {
	profile: (typeof FACE_CARDS)[number];
	script: Buffer;
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	readFace?: () => FacePropSample | null;
}

export function faceCardTracker({
	anchor = "floating",
	width,
	height,
	values,
}: Pick<Options, "width" | "height" | "values"> & {
	anchor?: "floating" | "bridge";
}) {
	if (
		![width, height].every((n) => Number.isSafeInteger(n) && n > 0) ||
		values.some(
			(n) => n !== undefined && (!Number.isFinite(n) || n < 0 || n > 1)
		)
	)
		throw new RangeError("Invalid face card settings.");
	const history: { angle: number; x: number; y: number }[] = [];
	const bridgeMode = anchor === "bridge";
	const historySize = bridgeMode ? 5 : 3;
	const currentPosition = bridgeMode ? 0.24 : 1;
	const size = bridgeMode ? 1.5 : 8 * (values[1] ?? 0.5);
	const pivotX = values[2] ?? 0.5;
	const pivotY = Math.fround(1 - (values[3] ?? 0.5));
	const aspect = width / height;
	return ({ sample }: { sample: FacePropSample | null }): Pose => {
		const bridge = sample?.points[43],
			chin = sample?.points[16];
		if (!bridge || !chin) return { scale: 0 };
		if (![bridge.x, bridge.y, chin.x, chin.y].every(Number.isFinite))
			throw new RangeError("Invalid face card coordinates.");
		const x = Math.fround(bridge.x / width);
		const y = Math.fround(1 - bridge.y / height);
		const dx = x - Math.fround(chin.x / width),
			dy = y - Math.fround(1 - chin.y / height);
		const angle = Math.atan2(dy, dx) - Math.PI / 2;
		// Native tilt averages directions. Position uses a separate, fixed weight.
		const speed = Math.abs(angle - (history[0]?.angle ?? angle)) * 60;
		const current = Math.max(0.1, 1 - speed / Math.PI);
		history.unshift({ angle, x, y });
		if (history.length > historySize) history.pop();
		let sin = 0,
			cos = 0;
		let px = bridgeMode ? x : x + dx / 2,
			py = bridgeMode ? y : y + dy / 2;
		for (const [i, previous] of history.entries()) {
			const weight = i === 0 ? current : (1 - current) / (history.length - 1);
			sin += Math.sin(previous.angle) * weight;
			cos += Math.cos(previous.angle) * weight;
			if (i > 0 && bridgeMode) {
				const share = (1 - currentPosition) / (history.length - 1);
				px += (previous.x - x) * share;
				py += (previous.y - y) * share;
			}
		}
		return {
			x: px,
			y: py,
			angle: (-Math.atan2(sin, cos) * 180) / Math.PI,
			scale: (2 * size * Math.hypot(dx, dy)) / (aspect + 1),
			pivotX,
			pivotY,
		};
	};
}

export function faceCardGraph({
	profile,
	script,
	width,
	height,
	values,
	readFace,
}: Options) {
	const graph = layerGraph({ width, height });
	const track = faceCardTracker({ width, height, values });
	const { place } = layerLayout({ animation: script, width, height, graph });
	const speed = layerSpeed({ speed: values[0] ?? profile.defaultValue });
	let pose: Pose = { scale: 0 };
	let background = 0;
	for (const [index, id] of profile.layerIds.entries()) {
		const layer = place({ layer: -index - 1, id });
		background = graph.place({ layer, pose: () => pose, over: { background } });
	}
	let time = 0;
	return {
		...graph,
		indices: () =>
			profile.streams.map(({ fps, strips }) =>
				imageIndex({ time, span: 3, fps, frames: strips[0].frames, loop: true })
			),
		update({ seconds }: { seconds: number }) {
			if (!Number.isFinite(seconds) || seconds < 0)
				throw new RangeError("Invalid face card time.");
			time = layerElapsed({ seconds, speed }) % 3;
			pose = track({ sample: readFace?.() ?? null });
		},
	};
}
