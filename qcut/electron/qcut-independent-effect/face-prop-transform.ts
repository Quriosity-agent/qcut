import {
	heartCameraAxes,
	reverseFaceTilt,
	seekFaceLayout,
	type FaceSide,
} from "./seek-face.js";
import { faceCompositionTime } from "./lumi-face-motion.js";
import { faceLayerKeyframes } from "./lumi-face-keyframes.js";
import type { LumiFaceProfile } from "./lumi-face-profile.js";
import type { FACE_PROP_PROFILES } from "./face-prop-presets.js";

type Profile = Exclude<
	(typeof FACE_PROP_PROFILES)[number],
	{
		kind:
			| "face-echo"
			| "face-caption"
			| "face-warp"
			| "face-liquify"
			| "face-panel"
			| "face-eyes"
			| "face-tint"
			| "face-scene";
	}
>;

export interface FacePropSample {
	trackId?: number;
	secondary?: FacePropSample;
	/** Landmarks, a dense face surface or concatenated eye surfaces in top-left pixels. Pose angles are radians. */
	points: readonly { x: number; y: number }[];
	camera?: readonly number[];
	yaw?: number;
	pitch?: number;
	roll?: number;
	/** One top-down byte per mask pixel, 255 for foreground. */
	matte?: Uint8Array;
}

type Vec = [number, number, number];
export type Basis = [Vec, Vec, Vec];
interface Camera {
	axes: Basis;
	origin: Vec;
}
export interface Layout {
	stretch?: boolean;
	clipY?: number;
	space?: "face" | "roll" | "camera";
	offset: Vec;
	scale: [number, number];
	local?: Basis;
	size?: number;
	shift?: [number, number];
	opacity?: number;
}

export function rotate({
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

function cameraProjection({
	width,
	height,
	cameraScaleY = 1,
	verticalFov = false,
}: Canvas & { cameraScaleY?: number; verticalFov?: boolean }): Vec {
	if (verticalFov) {
		const y = Math.fround(1 / Math.fround(Math.tan(Math.PI / 6)));
		return [Math.fround(y / Math.fround(width / height)), y, -1];
	}
	return [
		2 * focalRatio,
		(2 * focalRatio * width) / (height * cameraScaleY),
		-1,
	];
}

export function projectFaceMesh({
	camera,
	width,
	height,
	offset,
	scale,
}: Canvas & { camera: Camera; offset: Vec; scale: Vec }) {
	const { axes, origin } = camera;
	const [fx, fy] = cameraProjection({ width, height });
	const center = transform({ axes, point: offset });
	const near = 0.1,
		far = 10000;
	const a = (far + near) / (far - near),
		b = (2 * far * near) / (far - near);
	const clip = axes.flatMap(([x, y, z], i) => [
		fx * x * scale[i],
		fy * y * scale[i],
		-a * z * scale[i],
		-z * scale[i],
	]);
	const depth = -origin[2] - center[2];
	return [
		...clip,
		fx * (origin[0] + center[0]),
		fy * (origin[1] + center[1]),
		a * depth - b,
		depth,
	];
}

export function storedFaceCamera({
	matrix: m,
}: {
	matrix: readonly number[];
}): Camera {
	if (m.length !== 12 || !m.every(Number.isFinite) || m[11] >= 0)
		throw new RangeError("Invalid face camera transform.");
	// Transport is row-major. Sprite projection expects the three basis columns.
	return {
		axes: [
			[m[0], m[3], m[6]],
			[m[1], m[4], m[7]],
			[m[2], m[5], m[8]],
		],
		origin: [m[9], m[10], m[11]],
	};
}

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
	if (sample.camera) return storedFaceCamera({ matrix: sample.camera });
	const left = points[104],
		right = points[105];
	const dx = right.x - left.x,
		dy = right.y - left.y;
	const span = Math.hypot(dx, dy);
	if (span < 1) return null;
	// Use the observed eye axis: the filtered roll can lag during fast tilts.
	const eyeAngle = Math.atan2(-dy, dx);
	const sin = Math.sin(eyeAngle);
	const cos = Math.cos(eyeAngle);
	const focal = width * focalRatio;
	const eyeX = (left.x + right.x) / 2;
	const eyeY = (left.y + right.y) / 2;
	const azimuth = Math.atan2(eyeX - width / 2, focal);
	const elevation = Math.atan2(height / 2 - eyeY, focal);
	const axes = rotate({
		x: pitch - 0.015 + 1.29 * elevation,
		y: -1.3 * yaw - azimuth * cos - elevation * sin,
		z: eyeAngle - 0.04,
	});

	// In the calibrated head space the chin is about 3.45 units below the
	// eyes. Its perpendicular distance is less sensitive to yaw than pupil span.
	const chin = points[16];
	const rise = (chin.x - eyeX) * sin + (chin.y - eyeY) * cos;
	if (rise <= 0) return null;
	const pixelsPerUnit = 0.9 * (rise / 3.45) + 0.1 * (span / 1.9);
	const depth = (focal / pixelsPerUnit) * (acquiring ? 0.87 : 1);

	// Back-project the nose bridge at its own depth before removing its
	// rotated local offset. Using the eye midpoint alone shifts oblique faces.
	const bridge = points[43];
	const offset = transform({ axes, point: [-0.06, 0.32, 1] });
	const unit = (depth - offset[2]) / focal;
	const x = (bridge.x - width / 2) * unit - offset[0];
	const y = (height / 2 - bridge.y) * unit - offset[1] + 0.36 * elevation;
	return { origin: [x, y, -depth], axes };
}

type Controls = readonly (number | undefined)[];
function layout({
	side,
	profile,
	values,
	previous,
}: {
	profile: Profile;
	side?: FaceSide;
	values: Controls;
	previous?: Basis;
}): Layout[] {
	if (profile.kind === "seek-face")
		return seekFaceLayout({
			side,
			profile,
			values,
			previous,
			rotation: rotate,
		});
	const [primary, secondary, third] = values;
	const tilt = Math.PI / 18;
	switch (profile.effectId) {
		case "7395461320050593064": {
			const size = 0.5 + (secondary ?? 0.5);
			return [
				{
					offset: [2.4, 3.4, 0],
					scale: [3, 3],
					local: previous
						? reverseFaceTilt({ previous })
						: rotate({ x: 0.24928, y: 0.09061, z: -0.05751 }),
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

function spriteDimensions({
	profile,
	source,
}: {
	profile: LumiFaceProfile;
	source: number;
}) {
	if (profile.clip)
		return { width: profile.clip.width / 2, height: profile.clip.height };
	return profile.streams[source].strips[0];
}
function spriteLayout({
	seconds,
	profile,
	values,
}: {
	profile: LumiFaceProfile;
	seconds: number;
	values: Controls;
}): Layout[] {
	const keys = [
		profile.slider,
		profile.secondarySlider,
		...(profile.extraControls ?? []).map((control) => control.key),
	];
	const defaults = [
		profile.defaultValue,
		profile.secondaryDefault,
		...(profile.extraControls ?? []).map((control) => control.defaultValue),
	];
	function sample({
		key,
		curve: [low, center, high],
	}: {
		key: string;
		curve: readonly [number, number, number];
	}) {
		const index = keys.indexOf("effects_adjust_" + key);
		const pivot = defaults[index];
		const value = values[index];
		if (value === undefined || pivot === undefined || value === pivot)
			return center;
		return value < pivot
			? center + ((low - center) * (pivot - value)) / pivot
			: center + ((high - center) * (value - pivot)) / (1 - pivot);
	}
	const time = faceCompositionTime({ profile, seconds, speed: values[0] });
	return profile.sprites.map((sprite, layer) => {
		const { width, height } = spriteDimensions({
			profile,
			source: sprite.source,
		});
		const longest = Math.max(width, height);
		const { size, opacity: fade } = faceLayerKeyframes({
			seconds: time,
			layer,
			animation: profile.animation,
			size: sample({ key: "size", curve: sprite.scale }),
		});
		// The pivot is fixed on the unscaled quad. Only the distance from it scales.
		const px = ((2 * sprite.pivot[0] - 1) * width) / longest;
		const py = ((2 * sprite.pivot[1] - 1) * height) / longest;
		const local = rotate({ z: sprite.angle });
		const offset = transform({
			axes: local,
			point: [-px * size, -py * size, 0],
		});
		offset[0] += px;
		offset[1] += py;
		// Legacy curves were measured relative to the capture pivot. Explicit spaces use scene coordinates.
		offset[0] +=
			(sprite.space ? 0 : 1 / 45) +
			sample({ key: "horizontal_shift", curve: sprite.x });
		offset[1] += sample({ key: "vertical_shift", curve: sprite.y });
		offset[2] += 1;
		const gain = keys.findIndex(
			(key) =>
				key === "effects_adjust_background_animation" ||
				(key === "effects_adjust_intensity" && !profile.warp?.adjustIntensity)
		);
		const opacity = gain < 0 ? 1 : 2 * (values[gain] ?? defaults[gain] ?? 0.5);
		return {
			offset,
			scale: [size, size],
			local,
			opacity:
				(profile.weightedAlpha || profile.clip
					? opacity
					: Math.min(1, opacity)) * fade,
			space: sprite.space,
		};
	});
}

function rollBasis({ axes }: { axes: Basis }): Basis {
	// The capture discards quaternion X and Y without renormalizing W and Z.
	const c = (1 + axes[0][0] + axes[1][1] - axes[2][2]) / 2;
	const s = (axes[0][1] - axes[1][0]) / 2;
	return [
		[c, s, 0],
		[-s, c, 0],
		[0, 0, 1],
	];
}

export function projectFacePlane({
	width,
	height,
	camera,
	strip,
	cameraScaleY = 1,
	verticalFov,
	placement: {
		offset,
		scale,
		local,
		size = 1,
		shift = [0, 0],
		opacity = 1,
		space,
		clipY = 0,
		stretch = false,
	},
}: Canvas & {
	camera: Camera;
	strip: Canvas;
	placement: Layout;
	cameraScaleY?: number;
	verticalFov?: boolean;
}) {
	const { axes, origin } = camera;
	const projection = cameraProjection({
		width,
		height,
		cameraScaleY,
		verticalFov,
	});
	// Billboards share the camera translation. Roll-only layers keep the twist about its optical axis.
	const basis =
		space === "roll"
			? rollBasis({ axes })
			: space === "camera"
				? rotate({})
				: axes;
	const longest = Math.max(strip.width, strip.height);
	const [a, b] = local
		? [
				transform({ axes: basis, point: local[0] }),
				transform({ axes: basis, point: local[1] }),
			]
		: basis;
	const center = transform({ axes: basis, point: offset });
	for (let axis = 0; axis < 3; axis++) {
		center[axis] =
			(origin[axis] +
				center[axis] +
				a[axis] * scale[0] * shift[0] +
				b[axis] * scale[1] * shift[1]) *
			projection[axis];
	}
	center[1] += clipY;
	const sx = stretch
		? scale[0] * size
		: (scale[0] * size * strip.width) / longest;
	const sy = stretch
		? scale[1] * size
		: (scale[1] * size * strip.height) / longest;
	const columns: Basis = [
		[a[0] * projection[0] * sx, a[1] * projection[1] * sx, -a[2] * sx],
		[b[0] * projection[0] * sy, b[1] * projection[1] * sy, -b[2] * sy],
		center,
	];
	return {
		opacity,
		rows: inversePlane({ columns }),
		depth: columns.map((axis) => axis[2]),
	};
}

export function projectFaceProps({
	side,
	seconds = 0,
	cameraScaleY = 1,
	profile,
	camera,
	previous,
	values,
	width,
	height,
}: Canvas & {
	profile: Profile | LumiFaceProfile;
	side?: FaceSide;
	camera: Camera;
	seconds?: number;
	cameraScaleY?: number;
	previous?: Basis;
	values: Controls;
}) {
	const layers =
		profile.kind === "lumi-face"
			? spriteLayout({ profile, values, seconds })
			: layout({
					side,
					profile,
					values,
					previous:
						previous && cameraScaleY !== 1
							? heartCameraAxes({ axes: previous, scaleY: cameraScaleY })
							: previous,
				});
	return layers.map((placement, index) => {
		const strip =
			profile.kind === "lumi-face"
				? spriteDimensions({ profile, source: profile.sprites[index].source })
				: profile.streams[index].strips[0];
		return projectFacePlane({
			width,
			height,
			camera,
			strip,
			cameraScaleY,
			placement,
		});
	});
}
