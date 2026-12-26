import { describe, expect, it } from "vitest";
import {
	trailStrip,
	TRAIL_NODES,
} from "../qcut-independent-effect/body-trail-strip.js";
import { trailMotion } from "../qcut-independent-effect/body-trail-motion.js";
import { BODY_TRAILS } from "../qcut-independent-effect/body-trail-presets.js";
import { bodyTrailGraph } from "../qcut-independent-effect/body-trail.js";
import type { BodyPose } from "../qcut-independent-effect/effect-pose.js";

const [fire, stars, notes, geometry, secondNotes, symbols] = BODY_TRAILS;
function pose({ x, score = 1 }: { x: number; score?: number }): BodyPose {
	return {
		rect: { x: 0, y: 0, width: 1, height: 1 },
		points: Array.from({ length: 18 }, () => ({
			x,
			y: 0.6,
			score,
			valid: score > 0,
		})),
	};
}
function stills({
	profile,
	rate,
	count,
}: {
	profile: (typeof BODY_TRAILS)[number];
	rate: number;
	count: number;
}) {
	const state = trailMotion({ profile, aspect: 9 / 16 });
	return Array.from({ length: count }, (_, time) =>
		state.update({ time, seconds: time / rate, pose: null })
	);
}
describe("wrist trails", () => {
	it.each([
		{ profile: symbols, x: -0.3203, y: 0.16571, width: 0.09455, tile: 0.875 },
		{ profile: stars, x: 0.16746, y: 0.02759, width: 0.03, tile: 0.5 },
		{ profile: notes, x: -0.0918, y: 0.54056, width: 0.09455, tile: 96 / 255 },
	])("spawns the authored $profile.name sheet at the previous emitter center", ({
		profile,
		x,
		y,
		width,
		tile,
	}) => {
		const [idle, initial] = stills({ profile, rate: 4, count: 2 });
		expect(idle.sprites).toHaveLength(0);
		expect(initial.sprites).toHaveLength(8);
		for (const [k, n] of [x, y, width, 0.12613, tile].entries())
			expect(initial.sprites[k]).toBeCloseTo(n, 4);
	});
	it("uses a predicted microsecond timestamp for the note intro", () => {
		for (const [rate, first] of [
			[4, 1],
			[15, 1],
			[20, 2],
			[24, 2],
			[60, 6],
		]) {
			const frames = stills({ profile: notes, rate, count: 9 });
			expect(frames.findIndex((f) => f.active)).toBe(first);
		}
	});
	it("retains feedback and frozen emitters across the fifth second", () => {
		const f = stills({ profile: geometry, rate: 24, count: 145 });
		expect(f.slice(0, 3).map((v) => v.active)).toEqual([false, false, true]);
		expect(f[95].sprites).toHaveLength(25 * 8);
		expect(f.slice(96, 121).every((v) => !v.active && !v.sprites.length)).toBe(
			true
		);
		expect(f[96].keep).toBe(true);
		expect(f[120].keep).toBe(true);
		expect(f[121].keep).toBe(true);
		expect(f[121].sprites).toHaveLength(25 * 8);
		expect(f[2].keep).toBe(false);
		expect(f[144].sprites).toHaveLength(26 * 8);
	});
	it("preserves asymmetric emitter limits and advances survivors in queue order", () => {
		const frames = stills({ profile: symbols, rate: 24, count: 720 });
		expect(
			[24, 90, 120, 223, 719].map((i) => frames[i].sprites.length / 8)
		).toEqual([11, 24, 27, 31, 24]);
		expect(Math.max(...frames.map((f) => f.sprites.length / 8))).toBe(33);
		expect(
			stills({ profile: symbols, rate: 2, count: 260 })[259].sprites
		).toHaveLength(24 * 8);
	});
	it("keeps the two motion gates independent when a wrist moves out of view", () => {
		const state = trailMotion({ profile: symbols, aspect: 1 });
		const run = ({
			time,
			x,
			score = 1,
		}: {
			time: number;
			x: number;
			score?: number;
		}) => state.update({ time, seconds: time / 24, pose: pose({ x, score }) });
		run({ time: 0, x: 0.8 });
		const next = run({ time: 1, x: 0.8 });
		expect(next.right).toHaveLength(0);
		expect(next.left).toHaveLength(16);
		expect(run({ time: 2, x: 0.1, score: 0.12 })).toMatchObject({
			right: [],
			left: [],
			sprites: [],
		});
		expect(run({ time: 3, x: 0.7 }).left).toHaveLength(0);
		expect(run({ time: 4, x: 0.6 }).left).toHaveLength(16);
	});
	it("preserves the unindexed right-hand history on the second note trail", () => {
		for (const profile of [geometry, secondNotes]) {
			const state = trailMotion({ profile, aspect: 1 });
			const frames = Array.from({ length: 8 }, (_, time) =>
				state.update({ time, seconds: time / 24, pose: pose({ x: 0.85 }) })
			);
			expect(frames[6].right.length > 0).toBe(profile === secondNotes);
		}
	});
	it("does not advance on repeat and discards a preceding sequence on rewind", () => {
		const state = trailMotion({ profile: symbols, aspect: 1 });
		const idle = { time: 0, seconds: 0, pose: null };
		const first = state.update(idle);
		const next = state.update({ time: 1, seconds: 0.25, pose: null });
		expect(
			state.update({ time: 1, seconds: 0.25, pose: pose({ x: 0.75 }) })
		).toEqual(next);
		state.update({ time: 2, seconds: 0.5, pose: pose({ x: 0.65 }) });
		expect(state.update(idle)).toEqual(first);
		expect(state.update({ time: 1, seconds: 0.25, pose: null })).toEqual(next);
	});
	it("reverses the texture edge only on a 3D reversal without a miter", () => {
		const nodes = [
			{ x: 0.22565177, y: -0.09758312, z: -10.3186436 },
			{ x: 0.16261442, y: -0.02744593, z: -10.3247004 },
			{ x: 0.20850652, y: -0.01445061, z: -10.326251 },
		];
		const s = trailStrip({ nodes, alpha: 0.75 });
		expect(s[10]).toBeCloseTo(0.56914, 4);
		expect(s[14]).toBeCloseTo(0.76574, 4);
		expect(s[19]).toBe(-1.75);
		const turn = trailStrip({
			nodes: nodes.map((v) => ({ ...v, z: 0 })),
			alpha: 0.75,
		});
		expect(turn[19]).toBe(0.75);
	});
	it("bounds the strip, including duplicate positions", () => {
		const node = { x: 0, y: 0, z: 0 };
		const nodes = Array.from({ length: TRAIL_NODES }, () => node);
		expect(trailStrip({ nodes: [node], alpha: 1 })).toEqual([]);
		expect(trailStrip({ nodes, alpha: 1 }).every(Number.isFinite)).toBe(true);
		expect(() => trailStrip({ nodes: [...nodes, node], alpha: 1 })).toThrow(
			RangeError
		);
	});
	it.each(
		BODY_TRAILS
	)("binds the correct plate, history and blur size for $name", (profile) => {
		const graph = bodyTrailGraph({
			width: 480,
			height: 640,
			profile,
			shaders: [
				Buffer.from("uniform float u_Alpha;"),
				...Array.from({ length: 5 }, () => Buffer.alloc(0)),
			],
		});
		expect(graph.history).toEqual([{ source: 2, depth: 1, stride: 1 }]);
		const overlay = graph.passes.find(
			(p) => p.inputs.qParticleBase !== undefined
		);
		expect(overlay?.inputs.qParticleBase).toBe(
			profile === fire ? undefined : 2
		);
		const blur = graph.passes.filter((p) => p.width !== undefined);
		expect(blur.map(({ width, height }) => [width, height])).toEqual(
			Array.from({ length: 4 }, () =>
				profile === notes ? [120, 160] : [180, 320]
			)
		);
		const stamp = { seconds: 0, duration: 4, change: 0 };
		const initial = graph.historyTiming(stamp);
		const next = graph.historyTiming({ ...stamp, seconds: 0.25, change: 2 });
		expect(
			graph.historyTiming({ ...stamp, seconds: 0.25, change: 1 }).equals(next)
		).toBe(true);
		expect(graph.historyTiming(stamp).equals(initial)).toBe(true);
	});
});
