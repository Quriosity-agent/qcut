import type { FacePropSample } from "./face-prop-transform.js";
import { landmarkSize } from "./landmark-frame.js";

interface FrameSize {
	width: number;
	height: number;
}
interface EchoKey {
	x: number;
	y: number;
	scale: number;
}
interface EchoTrack {
	start: number;
	keys: EchoKey[];
}

function samples({
	source,
	field,
	count,
}: {
	source: string;
	field: "position" | "scale";
	count: number;
}) {
	const start = source.indexOf(field + "={");
	if (start < 0) throw new Error("Missing face echo track.");
	const series = source.slice(start).split("\n\t\t}", 1)[0];
	const values = Array.from(
		series.matchAll(/\{x=([-+.\deE]+),\s*y=([-+.\deE]+),/g),
		(m) => ({ x: Number(m[1]), y: Number(m[2]) })
	);
	if (
		values.length !== count ||
		!values.every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y))
	)
		throw new Error("Invalid face echo keys.");
	return values;
}

// Only parse the two sampled numeric channels from the verified asset.
export function parseEchoTrack({ bytes }: { bytes: Buffer }): EchoTrack {
	const source = bytes.toString("utf8").replaceAll("\r", "");
	const start = Number(/startFrame=(-?\d+),/.exec(source)?.[1]);
	const count = Number(/frameCount=(\d+),/.exec(source)?.[1]);
	if (
		!Number.isInteger(start) ||
		Math.abs(start) > 128 ||
		!Number.isInteger(count) ||
		count < 1 ||
		count > 128 ||
		!/frameRate=16,/.test(source)
	)
		throw new Error("Invalid face echo timeline.");
	const points = samples({ source, field: "position", count });
	const sizes = samples({ source, field: "scale", count });
	return {
		start,
		keys: points.map(({ x, y }, i) => ({ x, y, scale: sizes[i].x })),
	};
}

export function echoRegion({
	sample,
	width,
	height,
	magnification,
}: FrameSize & { sample: FacePropSample; magnification: number }) {
	const capture = landmarkSize({ width, height, lumi: true });
	let left = Infinity,
		right = -Infinity,
		top = Infinity,
		bottom = -Infinity;
	for (const point of sample.points) {
		const x = (point.x * capture.width) / width;
		const y = (point.y * capture.height) / height;
		left = Math.min(left, x);
		right = Math.max(right, x);
		top = Math.min(top, y);
		bottom = Math.max(bottom, y);
	}
	// The captured rectangle truncates origin and extent separately, before normalization.
	const w = Math.trunc(right - left) / capture.width;
	const h = Math.trunc(bottom - top) / capture.height;
	return [
		Math.trunc(left) / capture.width + w * 0.5,
		1 - Math.trunc(top) / capture.height - h * 0.5,
		Math.max(w, h) * Math.min(width / height, 1) * magnification,
	];
}

export function echoTime({ seconds }: { seconds: number }) {
	// The scene clock starts after 200 ms of pre-roll. Keep both conversions
	// so frames on a loop boundary round in the same direction as the player.
	return (seconds + 0.2 - 0.2) % (63 / 16);
}

export function missingEchoRegion() {
	// The first two values of a fresh Darwin Lua random stream.
	const next = ({ state }: { state: number }) => (state * 16807) % 2147483647;
	const first = next({ state: 1 });
	const x = 0.1 + (0.8 * first) / 2147483647;
	const y = 0.1 + (0.8 * next({ state: first })) / 2147483647;
	return [x, y, Math.min(x, 1 - x, y, 1 - y)];
}

type Values = readonly (number | undefined)[];
export function createEchoMotion({
	tracks,
	values,
	width,
	height,
}: FrameSize & { tracks: readonly EchoTrack[]; values: Values }) {
	const size = values[0] ?? 0.35;
	const horizontal = (values[2] ?? 0.5) * 0.5 - 0.25;
	const vertical = (values[1] ?? 0.5) - 0.5;
	const ratio = Math.max(width / height, 1);
	const initial = tracks.flatMap(() => [0, 0, 0.5]);
	let previous = initial;
	let last = -1;
	return ({ seconds }: { seconds: number }) => {
		if (seconds === last) return previous;
		if (seconds < last) previous = initial;
		last = seconds;
		if (values[3] === 0) return initial;
		const frame = echoTime({ seconds }) * 32 * Math.fround(values[3] ?? 0.5);
		let held = false;
		previous = tracks.flatMap(({ start, keys }, index) => {
			const position = frame - start;
			// At the terminal key there is no following sample to interpolate.
			// The player stops updating this layer and all later layers for one draw.
			if (position === keys.length - 1) held = true;
			if (held) return previous.slice(index * 3, index * 3 + 3);
			if (position < 0 || position > keys.length - 1) return [0, 0, 0];
			const low = Math.floor(position);
			const t = position - low;
			const a = keys[low],
				b = keys[Math.min(low + 1, keys.length - 1)];
			const x = 2 * (a.x * (1 - t) + b.x * t) - 1;
			const y = 1 - 2 * (a.y * (1 - t) + b.y * t);
			return [
				(x + (x < 0 ? horizontal : -horizontal)) * ratio,
				y * ratio + vertical,
				(a.scale * (1 - t) + b.scale * t) * size,
			];
		});
		return previous;
	};
}

export function orbitEchoes({
	sample,
	values,
	seconds,
	width,
	height,
}: FrameSize & {
	sample: FacePropSample | null;
	values: Values;
	seconds: number;
}) {
	if (!sample) return Array<number>(9).fill(0);
	const { x, y } = sample.points[45];
	const phase = (seconds + 0.2) * 5 * (values[3] ?? 0.5);
	const radius = values[2] ?? 0.4;
	return [0, 2, 4].flatMap((step) => [
		(2 * x) / width - 1 + radius * Math.sin(phase + step),
		1 -
			(2 * y) / height +
			(values[1] ?? 0.5) -
			0.5 +
			radius * Math.cos(phase + step),
		values[0] ?? 0.35,
	]);
}
