import type { BodyPose, PosePoint } from "./effect-pose.js";
import { hostTimestamp } from "./effect-clock.js";
import { trailSprites, type TrailSheet } from "./body-trail-sprites.js";
import {
	trailStrip,
	trailDistance,
	TRAIL_NODES,
	type TrailPoint,
} from "./body-trail-strip.js";

interface Control extends TrailPoint {
	life: number;
}
const weight = 0.65,
	decay = weight ** 7,
	normalization = (1 - weight ** 8) / (1 - weight);
const zero = { x: 0, y: 0, z: 0 };

function expire({ nodes, delta }: { nodes: Control[]; delta: number }) {
	let length = 0;
	for (let index = nodes.length - 1; index >= 0; index--) {
		const current = nodes[index];
		current.life -= delta;
		if (index > 0) length += trailDistance({ a: current, b: nodes[index - 1] });
		if (current.life <= 0 || length >= 1) {
			// At the second control point the strip sheds just one node.
			nodes.splice(0, index > 1 ? index + 1 : 1);
			break;
		}
	}
}
export function trailAnchor({
	x,
	y,
	aspect,
	trackEverySample = false,
	rolling = true,
	minimumStep = 0.01,
	lifetime = 1,
}: {
	x: number;
	y: number;
	aspect: number;
	trackEverySample?: boolean;
	rolling?: boolean;
	minimumStep?: number;
	lifetime?: number;
}) {
	const ring = Array.from({ length: 8 }, () => zero);
	const nodes: Control[] = [];
	let index = 0,
		visible = true,
		alpha = 0;
	let sum = zero,
		prior = zero,
		target = zero;
	let position = { x, y };
	function move({ point, slot }: { point: PosePoint; slot: number }) {
		const input = {
			x: Math.fround((2 * point.x - 1) * aspect),
			y: Math.fround(2 * point.y - 1),
			z: -10,
		};
		const last = ring[slot];
		const moved =
			Math.abs(input.x - last.x) > 0.1 * aspect ||
			Math.abs(input.y - last.y) > 0.1;
		if (point.score < 0.2 && moved) {
			visible = false;
			nodes.length = 0;
			prior = target;
			return;
		}
		visible = true;
		const out = ring[index];
		const f = Math.fround;
		function accumulate({ axis }: { axis: keyof TrailPoint }) {
			return f(
				f(f(sum[axis] - f(out[axis] * f(decay))) * f(weight)) + input[axis]
			);
		}
		sum = {
			x: accumulate({ axis: "x" }),
			y: accumulate({ axis: "y" }),
			z: accumulate({ axis: "z" }),
		};
		// The second note trail never writes the right wrist to its indexed history.
		if (rolling) ring[index] = input;
		index = (index + 1) % ring.length;
		position = {
			x: f(sum.x / f(normalization)),
			y: f(sum.y / f(normalization)),
		};
		if (trackEverySample || moved) {
			const a = Math.min(1, Math.max(0, (point.score - 0.2) / 0.8));
			alpha = (a * a * (3 - 2 * a)) ** 0.1;
			target = { ...position, z: f(sum.z / f(normalization)) };
		}
	}
	function update({
		point,
		delta,
		slot,
	}: {
		point?: PosePoint;
		delta: number;
		slot: number;
	}) {
		const origin = position;
		if (point) move({ point, slot });
		if (visible) {
			expire({ nodes, delta });
			if (trailDistance({ a: target, b: prior }) >= minimumStep) {
				if (nodes.length >= TRAIL_NODES) nodes.shift();
				nodes.push({ ...target, life: lifetime });
				prior = target;
			}
		}
		return { ...origin, visible };
	}
	return {
		update,
		get slot() {
			return (index + 7) % 8;
		},
		strip: () => trailStrip({ nodes, alpha }),
	};
}

export interface TrailSettings {
	sheet: TrailSheet;
	origin: readonly [number, number, number, number];
	timed: boolean;
	rollingRight: boolean;
}
export function trailMotion({
	profile,
	aspect,
}: {
	profile: TrailSettings;
	aspect: number;
}) {
	function create() {
		const [x, y, leftX, leftY] = profile.origin;
		return {
			right: trailAnchor({ x, y, aspect, rolling: profile.rollingRight }),
			left: trailAnchor({ x: leftX, y: leftY, aspect, trackEverySample: true }),
			sprites: trailSprites(profile),
		};
	}
	let state = create();
	let armed = false;
	let last = -1,
		previous = 0;
	let data = {
		active: false,
		keep: false,
		right: [] as number[],
		left: [] as number[],
		sprites: [] as number[],
	};
	function update({
		time,
		seconds,
		pose,
	}: {
		time: number;
		seconds: number;
		pose: BodyPose | null;
	}) {
		if (time === last && time !== 0) return data;
		if (time === 0) {
			state = create();
			armed = false;
		}
		const now = hostTimestamp({ seconds });
		const delta = time ? now - previous : 0;
		previous = now;
		last = time;
		const seek = now + delta - 0.2;
		const phase = seek % 5;
		const keep = time > 0 && (data.active || data.keep);
		const inside = phase > 0 && phase < 4;
		const active = profile.timed
			? inside && armed
			: profile.sheet !== "notes" || seek >= 0.1;
		// The cycle hides the output but preserves the previous ribbon for re-entry.
		if (profile.timed) armed = inside;
		if (!active) {
			data = { active: false, keep, right: [], left: [], sprites: [] };
			return data;
		}
		// Both motion gates read the left wrist cursor, even after one wrist drops out.
		const slot = state.left.slot;
		const hands = [
			state.right.update({ point: pose?.points[7], delta, slot }),
			state.left.update({ point: pose?.points[4], delta, slot }),
		];
		if (profile.sheet !== "fire") state.sprites.step({ hands, delta });
		data = {
			active,
			keep,
			right: state.right.strip(),
			left: state.left.strip(),
			sprites: state.sprites.pack(),
		};
		return data;
	}
	return { update };
}
