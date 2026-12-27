import {
	list,
	numbers,
	readAnimationLiteral,
	table,
} from "./animation-literal.js";
import { layerChannels } from "./layer-animation.js";
import {
	createFollowCrop,
	type FollowFace,
	type CropSettings,
} from "./follow-crop.js";
import type { ImageFollowProfile as FollowProfile } from "./follow-presets.js";

type FollowLayout = FollowProfile["layout"] | "retime";

function channel({
	text,
	name,
	track,
}: {
	text: string;
	name: string;
	track: string;
}) {
	const tracks = table(
		readAnimationLiteral({ text: text.replace(/^[ \t]*--.*$/gm, ""), name })
	);
	const sample = layerChannels({ tracks })({ name: track });
	const segments = list(tracks[track]);
	const [start] = numbers(list(segments[0])[1]);
	const [, end] = numbers(list(segments[segments.length - 1])[1]);
	const peak = Math.max(
		...segments.flatMap((part) =>
			list(list(part)[2]).map((vector) => numbers(vector)[0])
		)
	);
	return {
		peak,
		at: ({ progress }: { progress: number }) =>
			sample({ time: start + (end - start) * progress }),
	};
}
export function followTracks({
	text,
	layout,
}: {
	text: string;
	layout: FollowLayout;
}) {
	const size = channel({
		text,
		name: "ae_attribute1",
		track: "ADBE_Scale_0_0",
	});
	if (!(size.peak > 100)) throw new Error("Invalid follow camera scale track.");
	const tilt =
		layout === "tilt"
			? undefined
			: channel({ text, name: "ae_attribute2", track: "ADBE_Rotate_Z_1_1" });
	const push =
		layout === "pulse"
			? channel({ text, name: "ae_attribute3", track: "ADBE_Scale_0_1" })
			: undefined;
	return { size, tilt, push };
}

function settings({
	layout,
	values,
}: {
	layout: FollowLayout;
	values: readonly (number | undefined)[];
}) {
	const read = ({ index, initial }: { index: number; initial: number }) =>
		values[index] ?? initial;
	if (layout === "retime") {
		const [size = 0.5, pace] = values;
		return {
			scale: 0.9 - 0.3 * size,
			speed: pace === undefined ? 0.007 : 0.005 + 0.015 * pace,
			inertia: 0.48,
			velocity: 0.157,
			rotation: 0,
			margin: 0,
			push: 0,
			rate: 1,
		};
	}
	const crowd = layout === "crowd";
	const horizontal = read({ index: 1, initial: crowd ? 0.15 : 0.4 });
	const velocity = read({ index: 2, initial: 0.3 });
	const speed = read({ index: 3, initial: 0.15 });
	const range = read({ index: 0, initial: 0.5 });
	return {
		scale: crowd
			? 0.6 + 0.3 * range
			: layout === "pulse"
				? 0.3 + 0.9 * read({ index: 1, initial: 0.5 })
				: 0.5 + 0.5 * read({ index: 3, initial: 0.8 }),
		inertia: layout === "pulse" ? 0.5 : 0.4 + 0.55 * horizontal,
		speed: crowd ? 0.005 + 0.015 * speed : 0.007,
		velocity:
			layout === "pulse" ? 0.5 : 0.01 + 0.49 * (crowd ? velocity : horizontal),
		rotation: 2 * read({ index: 2, initial: 0.5 }),
		margin: 11 + 49 * read({ index: 0, initial: 0 }),
		push: 0.5 + 1.5 * read({ index: 0, initial: 0.3 }),
		rate: 0.5 + 1.5 * read({ index: 2, initial: 0.33 }),
	};
}

function approach({
	from,
	to,
	step,
}: {
	from: number;
	to: number;
	step: number;
}) {
	const delta = to - from;
	return Math.abs(delta) > step ? from + Math.sign(delta) * step : to;
}

function createIdle() {
	const recent: boolean[] = [];
	let visible = 0,
		missing = 0;
	let playing = false,
		start = 0,
		offset = 0,
		progress = 0;
	return ({
		seen,
		allowed,
		now,
		paused,
	}: {
		seen: boolean;
		allowed: boolean;
		now: number;
		paused: boolean;
	}) => {
		if (seen) visible++;
		else missing++;
		recent.push(seen);
		if (recent.length >= 10) recent.shift();
		const count = recent.filter(Boolean).length;
		if (count <= 3) visible = 0;
		if (count >= 5) missing = 0;
		if (playing && !paused) progress = (((now - start) % 3) / 3 + offset) % 1;
		const stop = !allowed || visible >= 10;
		if (stop) {
			offset = progress;
			playing = false;
		} else if (missing >= 10 && !playing) {
			if (!paused) start = now;
			playing = true;
		}
		return { playing, progress, stop };
	};
}

export function createFollowMotion({
	aspect,
	layout,
	values,
	tracks,
}: {
	aspect: number;
	layout: FollowLayout;
	values: readonly (number | undefined)[];
	tracks: ReturnType<typeof followTracks>;
}) {
	const rotate = layout === "tilt";
	const keepCenter = rotate || layout === "retime";
	const crop = createFollowCrop({ aspect, rotate });
	const idle = createIdle();
	const params = settings({ layout, values });
	const { scale, speed } = params;
	const turn = speed / 2;
	let last: CropSettings = {
		scale: 0.75,
		speed: 0.007,
		velocity: 0.157,
		inertia: 0.48,
		finish: false,
	};
	let zoom = 1,
		angle = 0,
		intro = 0,
		previousRatio = 1,
		index = 0;
	let paused = false;
	return ({
		seconds,
		duration,
		faces,
	}: {
		seconds: number;
		duration: number;
		faces: readonly FollowFace[];
	}) => {
		const time = Math.round(seconds * 1e6) / 1e6;
		const now = time + 0.2;
		const end = Math.max(3, Math.round(duration * 1e6) / 1e6 + 0.2);
		const remaining = Math.max(0, end - now);
		const release = Math.max(0, 1 - remaining) ** 2;
		const frame = crop({ faces, settings: last, reset: index === 1 });
		index++;
		const ratio = Math.fround(frame.ratio);
		const width =
			Math.fround(frame.x + frame.scale / 2) -
			Math.fround(frame.x - frame.scale / 2);
		const allowed =
			(remaining > 1 && Math.abs(ratio - scale) < 0.001) ||
			(ratio === 1 && remaining > 0.1);
		const { playing, progress, stop } = idle({
			seen: frame.visible,
			allowed,
			now,
			paused,
		});
		if (stop) intro = 0;
		const animation =
			1 +
			((100 / tracks.size.at({ progress }) - 1) * (1 - scale)) /
				(1 - 100 / tracks.size.peak);
		const rotation = rotate
			? -Math.fround(frame.angle) * params.rotation
			: ((tracks.tilt?.at({ progress }) ?? 0) * Math.PI) / 360;
		let velocity = params.velocity;
		paused = false;
		if (rotate) angle = rotation;
		if (width === 1) {
			zoom = Math.min(animation, width);
			angle = rotation;
		} else if (width > scale + speed) {
			intro++;
			zoom = animation + ((width - 1) * (animation - scale)) / (1 - scale);
			angle =
				Math.abs(rotation) > turn
					? rotation - Math.sign(rotation) * turn * intro
					: 0;
		} else if (playing) {
			const offCenter =
				Math.abs(frame.x - 0.5) > 0.05 || Math.abs(frame.y - 0.5) > 0.05;
			// A final clamped step can round to the target. The controller tests the gap before moving.
			paused =
				offCenter ||
				Math.abs(animation - zoom) > speed ||
				Math.abs(rotation - angle) > turn;
			if (!offCenter) {
				zoom = approach({ from: zoom, to: animation, step: speed });
				angle = approach({ from: angle, to: rotation, step: turn });
			}
		} else {
			zoom = approach({ from: zoom, to: scale, step: speed });
			angle = approach({ from: angle, to: 0, step: turn });
			if (Math.abs(zoom - scale) > speed || Math.abs(angle) > turn)
				velocity *= 0.1;
		}
		// The algorithm runs before this frame's controls and reads the prior crop during release.
		last = {
			finish: remaining <= 1,
			scale: Math.fround(
				remaining <= 1 ? previousRatio + (1 - previousRatio) * release : scale
			),
			speed: Math.fround(speed),
			inertia: Math.fround(params.inertia),
			velocity: Math.fround(velocity),
		};
		previousRatio = ratio;
		if (rotate)
			zoom =
				100 /
				(100 +
					params.margin * Math.min(1, time * 2) +
					(Math.abs(angle) * 180) / Math.PI);
		const pulse = tracks.push
			? 1 +
				(tracks.push.at({
					progress: (time % (3 / params.rate)) * (1 / 3) * params.rate,
				}) /
					100 -
					1) *
					params.push
			: 1;
		return {
			x: keepCenter ? frame.x : frame.x + (0.5 - frame.x) * release,
			y: keepCenter ? frame.y : frame.y + (0.5 - frame.y) * release,
			zoom: remaining <= 1 ? Math.min(1, zoom + (1 - zoom) * release) : zoom,
			angle: remaining <= 1 ? Math.min(1, angle * (1 - release)) : angle,
			pulse,
		};
	};
}
