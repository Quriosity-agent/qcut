import type { PresetControls } from "./animated-presets.js";
import type { TextureSequence } from "./seek-stream.js";
import type { Basis, Layout, rotate } from "./face-prop-transform.js";

interface Rig {
	offset: [number, number, number];
	scale: [number, number];
	anchor?:
		| "chin"
		| "horns"
		| "cross"
		| "cloud"
		| "hat"
		| "eyes"
		| "storm"
		| "graded";
	follow?: [number, number];
	clipOrigin?: number;
	fixedY?: number;
	size?: [number, number, number];
	zeroSpeed?: boolean;
}
export interface SeekFaceProfile extends PresetControls {
	family: "face-prop";
	kind: "seek-face";
	effectId: string;
	resourceId: string;
	packageHash: string;
	name: string;
	category: string;
	vip: boolean;
	requiresMatte: false;
	streams: readonly TextureSequence[];
	rig: Rig;
}
interface FaceSettings {
	profile: SeekFaceProfile;
	values: readonly (number | undefined)[];
}
export function seekFaceSpeed({ profile, values }: FaceSettings) {
	const slot =
		profile.secondarySlider === "effects_adjust_speed"
			? 1
			: profile.extraControls?.[0]?.key === "effects_adjust_speed"
				? 2
				: -1;
	if (slot < 0) return 1;
	const control = Math.fround(
		values[slot] ??
			(slot === 1
				? profile.secondaryDefault
				: profile.extraControls?.[0]?.defaultValue) ??
			0
	);
	return profile.rig.zeroSpeed ? 3 * control : 0.5 + 1.5 * control;
}
export function seekFaceFrames({
	profile,
	seconds,
	speed,
}: {
	profile: SeekFaceProfile;
	seconds: number;
	speed: number;
}) {
	if (profile.rig.anchor !== "cross" && profile.rig.anchor !== "storm") return;
	// Lua subtracts the detector preroll in seconds. Cancelling that offset
	// in integer microseconds shifts exact floor boundaries by one frame.
	const local = (200_000 + Math.round(seconds * 1e6)) / 1e6 - 0.2;
	if (profile.rig.anchor === "storm") {
		// The two strips share a 30 Hz scene cursor, independent of their asset FPS.
		const tick = Math.floor(local * 30);
		const frame = tick < 42 ? tick : 10 + ((tick - 42) % 32);
		return [frame, frame];
	}
	const frame = Math.floor(local * profile.streams[0].fps * speed);
	// The last image is an endpoint. The intro is played once.
	return [frame < 44 ? frame : 15 + ((frame - 44) % 29)];
}
function followAngles({
	previous,
	initial,
}: {
	previous?: Basis;
	initial: [number, number];
}) {
	if (!previous) return { x: initial[0], y: initial[1] };
	// The child reads its parent's previous YXZ pose, cancelling pitch and yaw only.
	const [x, y, z] = previous[2];
	return { x: Math.asin(Math.max(-1, Math.min(1, y))), y: -Math.atan2(x, z) };
}
export function createFaceSide() {
	let count = 0;
	let mirrored = true;
	let lastTime = -1;
	return ({ seconds, yaw = 0 }: { seconds: number; yaw?: number }) => {
		if (seconds < lastTime) {
			count = 0;
			mirrored = true;
		}
		lastTime = seconds;
		const previous = mirrored;
		if (count < 3) {
			count++;
			mirrored = yaw <= 0;
		}
		return { mirrored, previous, visible: count >= 3 };
	};
}
export type FaceSide = ReturnType<ReturnType<typeof createFaceSide>>;

export function seekFaceLayout({
	side,
	profile,
	values,
	previous,
	rotation,
}: FaceSettings & {
	side?: FaceSide;
	previous?: Basis;
	rotation: typeof rotate;
}): Layout[] {
	const { rig } = profile;
	const { anchor, offset, scale, follow, clipOrigin } = rig;
	const primary = profile.slider ? (values[0] ?? profile.defaultValue) : 0.5;
	const vertical =
		profile.secondarySlider === "effects_adjust_vertical_shift"
			? (values[1] ?? profile.secondaryDefault ?? 0.5)
			: (values[2] ?? profile.extraControls?.[0]?.defaultValue ?? 0.5);
	const size = 0.5 + primary;
	const local = follow
		? rotation(followAngles({ previous, initial: follow }))
		: undefined;
	switch (anchor) {
		case "storm": {
			const rise = 3 * (vertical - 0.5);
			return [
				{
					offset,
					scale,
					size,
					local,
					shift: [0, 1.35 * rise],
					opacity: values[2] ?? profile.extraControls?.[0]?.defaultValue ?? 0.8,
				},
				{
					offset: [0, 4.6, -0.8],
					scale: [6.6, 6.6],
					size,
					local,
					shift: [0, rise + 0.2 * (size - 1)],
				},
			];
		}
		case "hat": {
			if (!side?.visible) return [];
			const angle =
				5 +
				15 * (values[2] ?? profile.extraControls?.[0]?.defaultValue ?? 0.3) -
				(side.previous ? 9 : 0);
			const zoom = 0.5 + 1.5 * primary;
			return [
				{
					space: "roll",
					offset: side.mirrored ? [-1.4, 4.1, 0] : offset,
					scale: side.mirrored ? [-scale[0], scale[1]] : scale,
					local: rotation({ z: (angle * Math.PI) / 180 }),
					size: zoom,
					shift: [0.2 * (zoom - 1), 0.7 * (zoom - 1) + vertical - 0.5],
				},
			];
		}
		case "eyes":
			return [
				{
					offset,
					scale,
					size,
					shift: [
						2 * (values[2] ?? 0.5) - 1 - 0.2 * (size - 1),
						2 * vertical - 1,
					],
				},
			];
		case "chin":
			return [
				{
					offset,
					scale,
					size: 0.5 + 1.5 * primary,
					shift: [0, 1.3 * vertical - 1],
				},
			];
		case "horns": {
			const tilt = rotation({ x: -Math.PI / 18 });
			return [
				{ offset, scale, local: tilt },
				{ offset: [1.551, 3.47, 0], scale, local: tilt },
			];
		}
		case "cross":
			return [
				{
					offset,
					scale,
					local,
					size,
					shift: [0, 3 * (vertical - 0.5) + 0.2 * (size - 1)],
				},
			];
	}
	const [low, mid, high] = rig.size ?? [0.5, 1, 1.5];
	const adjusted =
		primary <= 0.5
			? low + 2 * primary * (mid - low)
			: mid + 2 * (primary - 0.5) * (high - mid);
	return [
		{
			offset,
			scale,
			local,
			size: adjusted,
			clipY:
				clipOrigin === undefined ? rig.fixedY : 12 * (vertical - clipOrigin),
			space: anchor === "cloud" ? "camera" : undefined,
		},
	];
}
