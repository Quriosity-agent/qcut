import { effectControls } from "./profiles.js";
import { streamIndex } from "./seek-stream.js";
import type { TRIGGER_PROFILES } from "./body-trigger-presets.js";
import type { BodyPose } from "./effect-pose.js";
export type Trigger = (typeof TRIGGER_PROFILES)[number];

interface Layer {
	x: number;
	y: number;
	visible: boolean;
	index: number;
}

function torso({ pose }: { pose: BodyPose }) {
	const { points: p } = pose;
	if (Math.min(p[1].score, p[8].score, p[11].score) <= 0.8) return;
	return {
		x: p[1].x + (p[8].x + p[11].x) / 2 - 1,
		y: p[1].y + (p[8].y + p[11].y) / 2 - 1,
	};
}

function placeBurst({
	pose,
	layer,
	armed,
	shift,
	first,
}: {
	pose: BodyPose;
	layer: Layer;
	armed: boolean;
	shift: number;
	first: Layer;
}) {
	const center = torso({ pose });
	if (!armed) {
		layer.x = center?.x ?? 0;
		layer.y = (center?.y ?? 0) + shift;
	} else if (center) {
		first.x = center.x;
		if (first === layer) first.y = shift;
	}
}

const starts = [0, 0.625, 0.8125];
const shakeEnd = 1.2;
const shakeScales = [1, 1.07, 1.1, 1.13, 1.17, 1.2, 1.2];

interface TriggerOptions {
	profile: Trigger;
	values: readonly (number | undefined)[];
}
function sequenceClock({ profile, values }: TriggerOptions) {
	const controls = effectControls({ profile });
	const settings = new Map(
		controls.map(({ key, defaultValue }, i) => [key, values[i] ?? defaultValue])
	);
	const speed = 0.5 + 1.5 * (settings.get("effects_adjust_speed") ?? 1 / 3);

	const rate =
		profile.layout === "burst" || profile.layout === "strike"
			? 1
			: Math.fround(0.8333);
	return {
		settings,
		rate,
		at: ({ seconds }: { seconds: number }) =>
			(Math.round(seconds * 1e6) / 1e6) * speed,
	};
}

// The shake continues beyond the last lightning cel. Only forward playback can retire tracking.
export function triggerFinished({ profile, values }: TriggerOptions) {
	const { rate, at } = sequenceClock({ profile, values });
	const end = Math.max(
		profile.layout === "strike" ? shakeEnd : 0,
		...profile.streams.map(
			({ fps, strips }, index) =>
				starts[index] + strips[0].frames / (fps * rate)
		)
	);
	return ({ seconds }: { seconds: number }) => at({ seconds }) >= end;
}

export function triggerMotion({
	profile,
	aspect,
	values,
}: TriggerOptions & { aspect: number }) {
	const { rate, at, settings } = sequenceClock({ profile, values });
	const size = 0.5 + (settings.get("effects_adjust_size") ?? 0.5);
	const shift = (settings.get("effects_adjust_vertical_shift") ?? 0.5) - 0.5;
	const hue = settings.get("effects_adjust_color") ?? 1;
	const burst = profile.layout === "burst";
	const layers: Layer[] = profile.streams.map((_, i) => ({
		x:
			"rest" in profile
				? profile.rest[0] * aspect
				: burst
					? [0.00390625, 0, 0.06015625][i] * aspect
					: 0,
		y: "rest" in profile ? profile.rest[1] : i === 2 ? 0.12578125 : 0,
		visible: false,
		index: 0,
	}));
	let time = 0;
	return {
		indices: () => layers.map(({ index }) => index),
		mix: () => [
			shakeScales[Math.floor(time * 30) % 15] ?? 1,
			Number(time > 0 && time < shakeEnd),
		],
		transform: ({ index }: { index: number }) => {
			const { x, y, visible } = layers[index];
			const span = visible ? size * (burst ? 0.5 : 1) : 0;
			return [(1 + x) / 2, (1 + y) / 2, span * aspect, span, hue];
		},
		update({ seconds, pose }: { seconds: number; pose: BodyPose | null }) {
			time = at({ seconds });
			for (const [i, stream] of profile.streams.entries()) {
				const { fps } = stream;
				const frames = stream.strips[0].frames;
				const elapsed = time - starts[i];
				const layer = layers[i];
				const armed = layer.visible;
				layer.visible = elapsed > 0 && elapsed < frames / (fps * rate);
				if (!layer.visible) continue;
				layer.index = streamIndex({
					seconds: elapsed,
					fps,
					frames,
					speed: rate,
					hold: true,
				});
				if (!pose || profile.layout === "shock") continue;
				if (profile.layout === "burst") {
					// Both authored horizontal updates target the first sprite, even while the title is visible.
					if (i !== 1)
						placeBurst({ pose, layer, armed, shift, first: layers[0] });
					continue;
				}
				if (armed) continue;
				const joint = pose.points[profile.joint];
				if (joint.score > 0.5) {
					layer.x = joint.x * 2 - 1 + profile.offset[0] * aspect;
					layer.y = joint.y * 2 - 1 + profile.offset[1] + shift;
				} else {
					layer.x = 0;
					layer.y = (profile.layout === "strike" ? -0.7 : 0) + shift;
				}
			}
		},
	};
}
