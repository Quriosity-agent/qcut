import { bodyControls, torso } from "./body-controls.js";
import { sequenceFrameIndex } from "./sequence.js";
import type { BodyPose } from "./effect-pose.js";
import type { BODY_PAIRS } from "./body-pair-presets.js";
export type Pair = (typeof BODY_PAIRS)[number];
interface Settings {
	width: number;
	height: number;
	values: readonly (number | undefined)[];
}
function indices({ profile, seconds }: { profile: Pair; seconds: number }) {
	// The orbit clock is already retimed from a microsecond timestamp. Its local seek keeps the remaining fraction.
	const seek =
		profile.layout === "orbit"
			? { seconds: 0, startOffset: seconds }
			: { seconds };
	return profile.streams.map(({ fps, strips }) =>
		sequenceFrameIndex({ ...seek, profile: { fps, frames: strips[0].frames } })
	);
}

export function bodyAverage() {
	const weight = 0.99;
	const history = new Float64Array(5);
	const norm = (1 - weight ** history.length) / (1 - weight);
	let sum = 0,
		cursor = 0;

	return ({ value }: { value: number }) => {
		sum =
			(sum - history[cursor] * weight ** (history.length - 1)) * weight + value;
		history[cursor] = value;
		cursor = (cursor + 1) % history.length;

		return sum / norm;
	};
}

export function bodyScale() {
	const average = bodyAverage();
	return ({ rect }: BodyPose) =>
		1 / average({ value: 1 / Math.sqrt(rect.width * rect.height) });
}

export function dancerMotion({
	profile,
	values,
	width,
	height,
}: Settings & { profile: Extract<Pair, { layout: "dancer" }> }) {
	const { shift, hue, size } = bodyControls({ profile, values });
	// Before the first detection the scene holds its authored vertical offset.
	let x = 0,
		y = 0.2,
		zoom = 1;
	const ratio = height / width;
	const scale = bodyScale();
	let current = 0;

	return {
		transform({ index }: { index: number }) {
			const [w, h] = profile.dimensions[index];
			return [(1 + x) / 2, (1 + y) / 2, zoom * w * ratio, zoom * h];
		},
		mix() {
			return [size * 2 - 0.5, hue];
		},
		indices: () => indices({ profile, seconds: current }),
		update({ seconds, pose }: { seconds: number; pose: BodyPose | null }) {
			current = seconds;
			if (!pose) return;
			zoom = scale(pose);

			const center = torso({ pose, confidence: 0.4, hipWeight: 0.6 });
			x = center?.x ?? 0;
			y = (center?.y ?? 0) + shift * 2 * zoom;
		},
	};
}

export function bodyDistance({ points: p }: BodyPose) {
	const len = ({ i, j }: { i: number; j: number }) =>
		Math.hypot(p[i].x - p[j].x, p[i].y - p[j].y);
	const hips = p[8].score > 0.5 && p[11].score > 0.5;
	const shoulder = p[2].score > 0.5 && p[5].score > 0.5;
	const height =
		hips && p[1].score > 0.5
			? Math.hypot(
					(p[8].x + p[11].x) * 0.5 - p[1].x,
					(p[8].y + p[11].y) * 0.5 - p[1].y
				)
			: 0;
	return Math.max(
		height,
		shoulder ? len({ i: 2, j: 5 }) * 1.05 : 0,
		hips ? len({ i: 8, j: 11 }) * 1.6 : 0
	);
}

export function perspective({
	distance,
	reference,
	exponent = 3,
}: {
	distance: number;
	reference: number;
	exponent?: number;
}) {
	const delta = distance - reference;
	const scale =
		1 + (2.1 * Math.abs(delta) ** exponent) / (delta + 0.01) / reference;
	return scale > 0.001 && Number.isFinite(scale) ? scale : 1;
}

export function orbitMotion({
	profile,
	values,
	width,
	height,
}: Settings & { profile: Extract<Pair, { layout: "orbit" }> }) {
	const { shift, hue, size, at } = bodyControls({ profile, values });
	const aspect = height / width;
	const layers = profile.streams.map(({ fps, strips }, index) => ({
		end: strips[0].frames / fps,
		y: 0,
		...profile.rings[index],
	}));
	const period = Math.max(...layers.map((l) => l.end));
	let time = 0,
		zoom = 1,
		x = 0,
		origin = 0,
		armed = false,
		follow = false;
	return {
		transform({ index }: { index: number }) {
			const { end, y, growth } = layers[index];
			const scale =
				time > 0 && time < end
					? zoom * size * (1 + (growth * time) / period)
					: 0;
			return [(1 + x) / 2, (1 + y) / 2, scale * aspect, scale, hue];
		},
		mix: () => [0],
		indices: () => indices({ profile, seconds: time }),
		update({ seconds, pose }: { seconds: number; pose: BodyPose | null }) {
			time = at({ seconds }) % period;
			const distance = pose ? bodyDistance(pose) : 0;
			if (distance > 0)
				zoom = perspective({ distance, reference: profile.reference });
			if (time === 0) {
				if (armed) {
					x = 0;
					for (const layer of layers) layer.y = 0;
					armed = false;
				}
				return;
			}
			// The first visible tick latches the tracking mode and the vertical origin.
			if (pose) {
				const center = torso({ pose });
				if (!armed) {
					follow = !!center;
					origin = center?.y ?? 0;
				}
				if (!follow || center) {
					x = follow && center ? center.x : 0;
					for (const layer of layers)
						layer.y =
							(follow ? origin : 0) + shift + (layer.travel * time) / period;
				}
			}
			armed = true;
		},
	};
}
