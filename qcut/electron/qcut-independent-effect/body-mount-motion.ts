import { bodyFrameTime } from "./body-anchor-motion.js";
import type { BODY_MOUNTS } from "./body-mount-presets.js";
import { bodyControls, torso } from "./body-controls.js";
import { bodyDistance, perspective } from "./body-pair-motion.js";
import type { BodyPose } from "./effect-pose.js";
import { sequenceFrameIndex } from "./sequence.js";

export type Mount = (typeof BODY_MOUNTS)[number];
const growth = [-0.2, 0, 0.2, 0.1, -0.1];
const travel = [0, -0.1, -0.21, -0.33, -0.48];

export function starFinished({
	profile,
	values,
}: {
	profile: Extract<Mount, { layout: "star" }>;
	values: readonly (number | undefined)[];
}) {
	const { at } = bodyControls({ profile, values });
	const end = Math.max(
		...profile.streams.map(({ fps, strips }) => strips[0].frames / fps)
	);
	return ({ seconds }: { seconds: number }) => at({ seconds }) >= end;
}

export function mountMotion({
	profile,
	frameRate,
	width,
	height,
	values,
}: {
	profile: Mount;
	frameRate: number;
	width: number;
	height: number;
	values: readonly (number | undefined)[];
}) {
	const { shift, hue, size, at, speed } = bodyControls({ profile, values });
	const { layout } = profile;
	const aspect = height / width;
	const gain = size * 2 - 1;
	const rates =
		layout === "stack"
			? [1, 1, 1.385, 1.27, 1]
			: layout === "cyber"
				? [1, 0.8333]
				: [];
	const spans = profile.streams.map(({ fps, strips }, index) => {
		const rate = Math.fround(rates[index] ?? 1);
		const frames = strips[0].frames;
		return { fps, rate, frames, duration: frames / (fps * rate), hold: true };
	});
	const end = spans[layout === "star" || layout === "halo" ? 1 : 0].duration;
	const period = end + (layout === "stack" || layout === "cyber" ? 1 : 1.2);
	let x =
		layout === "cyber"
			? -0.028125 * aspect
			: layout === "star"
				? -0.00625 * aspect
				: 0;
	let y = layout === "cyber" ? -0.0046875 : layout === "star" ? 0.11171875 : 0;
	let t = 0,
		zoom = 1,
		origin = 0,
		ratio = 0,
		armed = false,
		follow = false;
	if (layout === "stack") y = 2 * shift;
	let previousFrame = 0;
	const visible = ({ index }: { index: number }) =>
		t > 0 && t < end && t < spans[index].duration;
	const frame = ({ index }: { index: number }) =>
		sequenceFrameIndex({
			seconds: 0,
			startOffset: t * spans[index].rate,
			profile: spans[index],
		});
	return {
		hue,
		visible,
		indices: () => spans.map((_, index) => frame({ index })),
		occluded() {
			const i = previousFrame;
			return (i > 34 && i < 45) || (i > 67 && i < 79);
		},
		transform({ index }: { index: number }) {
			let w = 1,
				h = 1,
				cy = y;
			if (layout === "stack") {
				w = 0.617 * zoom * (1 + (growth[index] * t) / end);
				h = w;
				cy += travel[index] * ratio;
			} else if (layout === "star") {
				w = 0.7;
				h = 0.7;
			} else if (layout === "cyber") {
				w = 0.7;
				h = index === 0 ? 0.42 : 0.459;
			}
			return [
				(1 + x) / 2,
				(1 + cy) / 2,
				visible({ index }) ? w * aspect * gain : 0,
				h * gain,
				hue,
			];
		},
		update({ seconds, pose }: { seconds: number; pose: BodyPose | null }) {
			// The occlusion switch is evaluated before the component commits its newly requested texture.
			if (layout === "hat") previousFrame = frame({ index: 0 });
			const now =
				layout === "cyber" || layout === "stack"
					? bodyFrameTime({ seconds, frameRate }) * speed
					: at({ seconds });
			t = layout === "star" ? now : now % period;
			if (layout === "stack" && pose) {
				const distance = bodyDistance(pose);
				// The signed falloff includes one additional absolute delta from its softened sign.
				if (distance > 0)
					zoom = perspective({
						distance,
						reference: 0.35200002789497,
						exponent: 3.65,
					});
			}
			if (t <= 0 || t >= end) {
				if (layout === "stack") {
					x = 0;
					y = 2 * shift;
					ratio = 0;
				}
				armed = false;
				return;
			}
			if (pose) {
				const center = torso({
					pose,
					hipWeight: layout === "halo" ? 0.8 : 0.5,
				});
				if (!armed) {
					follow = !!center;
					origin = center?.y ?? 0;
				}
				if (layout === "star") {
					if (!armed) y = origin;
					if (!armed || center) x = center?.x ?? 0;
				} else if (!follow || center) {
					x = follow && center ? center.x : 0;
					y =
						(layout === "stack" ? 2 * shift : shift) +
						(layout === "stack" ? origin : follow && center ? center.y : 0);
					ratio = t / end;
				}
			}
			armed = true;
		},
	};
}
