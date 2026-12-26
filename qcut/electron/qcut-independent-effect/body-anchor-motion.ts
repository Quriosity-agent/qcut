import type { BodyAnchor } from "./body-anchor-presets.js";
import type { BodyPose } from "./effect-pose.js";
import { effectControls } from "./profiles.js";
import { streamIndex, type TextureSequence } from "./seek-stream.js";

type Setup = {
	profile: BodyAnchor;
	width: number;
	height: number;
	frameRate: number;
	values: readonly (number | undefined)[];
};

function bodyControls({ profile, values }: Pick<Setup, "profile" | "values">) {
	const controls = effectControls({ profile });
	const sliders = new Map(
		controls.map(({ key, defaultValue }, i) => [key, values[i] ?? defaultValue])
	);
	const { rig } = profile;
	return {
		speed: (sliders.get("effects_adjust_speed") ?? 1 / 3) * 1.5 + 0.5,
		size: rig.size * ((sliders.get("effects_adjust_size") ?? 0.5) + 0.5),
		shift:
			rig.shift + (sliders.get("effects_adjust_vertical_shift") ?? 0.5) - 0.5,
		hue: sliders.get("effects_adjust_color") ?? 1,
	};
}

// Extrapolate inside the 200 ms preroll before subtracting it. Rounding
// the difference first can make the layer visible one frame too early.
export function bodyFrameTime({
	seconds,
	frameRate,
}: {
	seconds: number;
	frameRate: number;
}) {
	if (
		!Number.isFinite(seconds) ||
		seconds < 0 ||
		!Number.isFinite(frameRate) ||
		frameRate <= 0
	)
		throw new RangeError("Invalid body effect time.");
	const tick = Math.round(seconds * 1e6);
	if (tick === 0) return 0;
	const previous = Math.round((seconds - 1 / frameRate) * 1e6);
	const lead = 200_000;
	return 2 * ((tick + lead) / 1e6) - (previous + lead) / 1e6 - lead / 1e6;
}

function duration({ stream }: { stream: TextureSequence }) {
	return stream.strips[0].frames / stream.fps;
}

function bodyAnimation({
	profile,
	frameRate,
	speed,
}: {
	profile: BodyAnchor;
	frameRate: number;
	speed: number;
}) {
	const { layout, streams, rig } = profile;
	const primary = streams[0];
	const secondary = streams[1];
	const length = duration({ stream: primary });
	const extra = secondary ? duration({ stream: secondary }) : 0;
	const end = rig.start + length;
	const speedWithinClip = layout === "blaze" || layout === "sun";
	let last = -1;
	function playhead({ now }: { now: number }) {
		switch (layout) {
			case "butterfly":
				return Math.min(now, length - 0.1);
			case "demon":
				return Math.min(now, length - 1 / primary.fps);
			case "halo":
				return now % (length + 1);
			case "totem":
				return (now * speed) % (length + 0.5);
			case "heart":
				return (now * speed) % (length + 2 * extra + 1);
			case "spark":
				return now * speed;
			default:
				return now;
		}
	}
	return ({ seconds }: { seconds: number }) => {
		const now = bodyFrameTime({ seconds, frameRate });
		const t = playhead({ now });
		const visible = t >= rig.start && t < end;
		// A repeated time seek lets the butterfly sequence advance one tick
		// before the next seek returns it to the held wing pose.
		const elapsed =
			layout === "butterfly" && last === t ? t + 1 / frameRate : t;
		last = elapsed;
		const clipTime = elapsed - rig.start;
		const index = visible
			? streamIndex({
					seconds:
						(clipTime === 0 && rig.start > 0 ? 1 / frameRate : clipTime) *
						(speedWithinClip ? speed : 1),
					frames: primary.strips[0].frames,
					fps: primary.fps,
					hold: speedWithinClip,
				})
			: 0;
		if (!secondary) return { visible, indices: [index], overlay: false };
		const phase = t - (layout === "heart" ? end : 1.5);
		const overlay = phase >= 0 && phase < extra * (layout === "heart" ? 2 : 1);
		const second = overlay
			? streamIndex({
					seconds: phase || 1 / frameRate,
					frames: secondary.strips[0].frames,
					fps: secondary.fps,
				})
			: 0;
		return { visible, indices: [index, second], overlay };
	};
}

export function createBodyMotion({
	profile,
	frameRate,
	width,
	height,
	values,
}: Setup) {
	const { layout, rig } = profile;
	const { speed, size, hue, shift } = bodyControls({ profile, values });
	const animate = bodyAnimation({ profile, frameRate, speed });
	const strip = profile.streams[0].strips[0];
	const extent = Math.max(strip.width, strip.height);
	const sx = (size * strip.width * height) / (extent * width);
	const sy = ((size * strip.height) / extent) * (layout === "halo" ? 3 / 8 : 1);
	const fixed = layout === "sun";
	const [left, top, initial] = rig.rest;
	let x = (left * height) / width,
		y = fixed ? top - shift * initial : top,
		scale: number = initial;
	let first = true,
		shown = true,
		singular = false;
	return ({ seconds, pose }: { seconds: number; pose: BodyPose | null }) => {
		const { visible, indices, overlay } = animate({ seconds });
		// With no skeleton, the authored transform (or last tracked transform)
		// persists. A tracked but invalid joint explicitly hides its child.
		if (pose) {
			const point = pose.points[rig.anchor];
			shown = point.valid && point.score > 0;
			if (shown) {
				x = point.x * 2 - 1;
				y = point.y * 2 - 1;
				scale = (1 + pose.rect.width * pose.rect.height) * 0.5;
			}
		}
		// A world-scale assignment made against the uninitialized parent on
		// the first update leaves the sun plane singular for this session.
		if (first && pose && fixed) singular = true;
		const draw = shown && visible && !singular && !(first && pose);
		first = false;
		const stretch = fixed ? 1 : scale;
		const front = !!pose && pose.points[5].x > pose.points[2].x;
		return {
			indices,
			overlay,
			clock: [
				(1 + x) * 0.5,
				(1 + y + shift * scale) * 0.5,
				draw ? sx * stretch : 0,
				sy * stretch,
				front ? 0 : 1,
				hue,
			],
		};
	};
}
