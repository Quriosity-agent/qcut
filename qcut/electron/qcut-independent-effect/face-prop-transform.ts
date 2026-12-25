import type { FACE_PROP_PROFILES } from "./face-prop-presets.js";

type Profile = (typeof FACE_PROP_PROFILES)[number];

export interface FacePropSample {
	/** 106 landmarks in top-left pixel coordinates. Pose angles are radians. */
	points: readonly { x: number; y: number }[];
	yaw?: number;
	pitch?: number;
	roll?: number;
	/** One top-down byte per mask pixel, 255 for foreground. */
	matte?: Uint8Array;
}

type Vec = [number, number, number];
type Basis = [Vec, Vec, Vec];
interface Camera {
	axes: Basis;
	origin: Vec;
}
interface Layout {
	offset: Vec;
	scale: [number, number];
	local?: Basis;
	size?: number;
	shift?: [number, number];
	opacity?: number;
}

function rotate({
	x = 0,
	y = 0,
	z = 0,
}: {
	x?: number;
	y?: number;
	z?: number;
}): Basis {
	const a = Math.cos(x);
	const b = Math.sin(x);
	const c = Math.cos(y);
	const d = Math.sin(y);
	const e = Math.cos(z);
	const f = Math.sin(z);
	return [
		[e * c, f * c, -d],
		[e * d * b - f * a, f * d * b + e * a, c * b],
		[e * d * a + f * b, f * d * a - e * b, c * a],
	];
}

function transform({
	axes: [a, b, c],
	point: [x, y, z],
}: {
	axes: Basis;
	point: Vec;
}): Vec {
	return [
		a[0] * x + b[0] * y + c[0] * z,
		a[1] * x + b[1] * y + c[1] * z,
		a[2] * x + b[2] * y + c[2] * z,
	];
}

interface Canvas {
	width: number;
	height: number;
}

const focalRatio = 16 / 9;

export function estimateFaceCamera({
	sample,
	acquiring = false,
	width,
	height,
}: Canvas & { sample: FacePropSample; acquiring?: boolean }): Camera | null {
	const { points, yaw = 0, pitch = 0, roll } = sample;
	if (
		points.length !== 106 ||
		!points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)) ||
		![yaw, pitch, roll ?? 0].every(Number.isFinite)
	)
		throw new RangeError("Invalid face landmarks.");
	const left = points[104],
		right = points[105];
	const dx = right.x - left.x,
		dy = right.y - left.y;
	const span = Math.hypot(dx, dy);
	if (span < 1) return null;
	const angle = roll ?? Math.atan2(-dy, dx);
	// Estimate the head pivot in eye space. Correct camera convergence away from canvas center.
	const focal = width * focalRatio;
	// Calibrated inter-pupil distance and eye-to-pivot depth in scene units.
	const eyeDepth = (focal * 1.82 * Math.max(0.65, Math.cos(yaw))) / span;
	// Native capture starts closer for the first two tracked samples.
	const distance = (eyeDepth + 1.58) * (acquiring ? 0.87 : 1);
	const unit = focal / distance;
	const lateral = 1.55 * yaw;
	const vertical = 0.2625 - 0.5 * pitch;
	const x =
		((left.x + right.x - width) * 0.5) / unit +
		Math.cos(angle) * lateral +
		Math.sin(angle) * vertical;
	const y =
		((height - left.y - right.y) * 0.5) / unit +
		Math.sin(angle) * lateral -
		Math.cos(angle) * vertical;

	return {
		origin: [x, y, -distance],
		axes: rotate({
			x: pitch + 0.05 + Math.atan2(y, distance),
			y: -1.3 * yaw - Math.atan2(x, distance),
			z: angle - 1.3 * yaw * Math.atan2(y, distance),
		}),
	};
}

function hammerLocal({ previous }: { previous?: Basis }): Basis {
	if (!previous) return rotate({ x: 0.24928, y: 0.09061, z: -0.05751 });
	// The animated child cancels pitch and yaw from the previous face pose, retaining roll.
	const [[a, b, c], [d, e, f], [g, h, i]] = previous;
	return [
		[a, b, -c],
		[d, e, -f],
		[-g, -h, i],
	];
}

type Controls = readonly (number | undefined)[];
function layout({
	profile,
	values,
	previous,
}: {
	profile: Profile;
	values: Controls;
	previous?: Basis;
}): Layout[] {
	const [primary, secondary, third] = values;
	const tilt = Math.PI / 18;
	switch (profile.effectId) {
		case "7395461320050593064": {
			const size = 0.5 + (secondary ?? 0.5);
			return [
				{
					offset: [2.4, 3.4, 0],
					scale: [3, 3],
					local: hammerLocal({ previous }),
					size,
					shift: [(size - 1) * 0.5, 0],
				},
			];
		}
		case "7395460797691972899": {
			const local = rotate({ x: -tilt });
			const size = 0.5 + (primary ?? 0.5);
			const shift = 4 * (third ?? 0.75) - 3;
			return [
				{
					offset: [-0.08, 1.6, -0.2],
					scale: [3.2, 3.2],
					local,
					opacity: secondary ?? 1,
				},
				{
					offset: [-2, 2.4, 0.1],
					scale: [1.95, 1.95],
					local,
					size,
					shift: [0, shift],
				},
				{
					offset: [2.6, 0.2, 0.1],
					scale: [2.8, 2.8],
					local,
					size,
					shift: [0, (shift * 1.95) / 2.8],
				},
			];
		}
		case "7395460849734880546":
			return [
				{
					offset: [-1.5, 3.6, -4],
					scale: [7.5, 8],
					local: rotate({ z: tilt }),
					opacity: primary ?? 1,
				},
				{
					offset: [0, -0.5, -0.5],
					scale: [4.8, 4.8],
					opacity: secondary ?? 0.2,
				},
			];
	}
}

// Inverse of the projected sprite plane. The sign of homogeneous depth rejects back projections.
function inversePlane({
	columns: [[a, d, g], [b, e, h], [c, f, i]],
}: {
	columns: Basis;
}) {
	const u = [e * i - f * h, c * h - b * i, b * f - c * e];
	const v = [f * g - d * i, a * i - c * g, c * d - a * f];
	const w = [d * h - e * g, b * g - a * h, a * e - b * d];
	const det = a * u[0] + d * u[1] + g * u[2];
	if (Math.abs(det) < 1e-8) return Array<number>(9).fill(0);
	return [...u, ...v, ...w].map((t) => t / det);
}

export function projectFaceProps({
	profile,
	camera,
	previous,
	values,
	width,
	height,
}: Canvas & {
	profile: Profile;
	camera: Camera;
	previous?: Basis;
	values: Controls;
}) {
	const { axes, origin } = camera;
	const projection = [2 * focalRatio, (2 * focalRatio * width) / height, -1];
	return layout({ profile, values, previous }).map(
		(
			{ offset, scale, local, size = 1, shift = [0, 0], opacity = 1 },
			index
		) => {
			const strip = profile.streams[index].strips[0];
			const longest = Math.max(strip.width, strip.height);
			const [a, b] = local
				? [
						transform({ axes, point: local[0] }),
						transform({ axes, point: local[1] }),
					]
				: axes;
			const center = transform({ axes, point: offset });
			for (let axis = 0; axis < 3; axis++) {
				center[axis] =
					(origin[axis] +
						center[axis] +
						a[axis] * scale[0] * shift[0] +
						b[axis] * scale[1] * shift[1]) *
					projection[axis];
			}
			const sx = (scale[0] * size * strip.width) / longest;
			const sy = (scale[1] * size * strip.height) / longest;
			const columns: Basis = [
				[a[0] * projection[0] * sx, a[1] * projection[1] * sx, -a[2] * sx],
				[b[0] * projection[0] * sy, b[1] * projection[1] * sy, -b[2] * sy],
				center,
			];
			return { opacity, rows: inversePlane({ columns }) };
		}
	);
}
