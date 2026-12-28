import { describe, expect, it } from "vitest";
import { bodyPathMotion } from "../qcut-independent-effect/body-path-motion.js";
import type { BodyPose } from "../qcut-independent-effect/effect-pose.js";

const size = { width: 1080, height: 1920 };
const empty = { lines: [], curves: [], coords: [], rects: [] };

function skeleton({ dx = 0, dy = 0 }: { dx?: number; dy?: number } = {}) {
	return {
		rect: { x: 0, y: 0, width: 1, height: 1 },
		points: Array.from({ length: 18 }, (_, i) => ({
			x: (i + dx) / size.width,
			y: (100 + i + dy) / size.height,
			score: 1,
			valid: true,
		})),
	};
}

function playback({
	count = 0.4,
	texture = 0.5,
}: {
	count?: number;
	texture?: number;
} = {}) {
	const draw = bodyPathMotion({ ...size, count, texture });
	for (let i = 0; i < 5; i++)
		expect(draw({ seconds: i / 24, pose: skeleton() })).toEqual(empty);
	let frame = 5;
	return ({ pose = skeleton() }: { pose?: BodyPose | null } = {}) =>
		draw({ seconds: frame++ / 24, pose });
}

describe("body path motion", () => {
	it("counts draws from the last start tick, even when timestamps repeat", () => {
		const draw = bodyPathMotion(size);
		const pose = skeleton();
		for (const seconds of [0, 0.02, 0.001, 3, 3, 4, 4])
			expect(draw({ seconds, pose })).toEqual(empty);
		const active = draw({ seconds: 4, pose });
		expect(active.coords).toHaveLength(7 * 4);
		expect(draw({ seconds: 0, pose: null })).toEqual(active);
	});

	it("matches the selection order, open edges and independent curve clock", () => {
		const draw = playback();
		const frames = Array.from({ length: 16 }, () => draw());
		const order = frames.map(({ coords }) =>
			coords.filter((_, i) => i % 4 === 0)
		);
		expect(order[0]).toEqual([10, 4, 1, 3, 14, 8, 0]);
		expect(frames[0].lines).toEqual([10, 110, 4, 104]);
		expect(frames[0].curves).toHaveLength(5 * 8);
		expect(frames[0].curves[4]).toBeCloseTo(10 - 169.22032, 4);
		expect(frames[0].curves[5]).toBeCloseTo(110 + 63.83327, 4);
		expect(frames[0].curves.slice(-2)).toEqual([0, 100]);
		expect(frames[2]).toEqual(frames[0]);
		expect(order[3]).toEqual([1, 14, 3, 4, 10, 8, 0]);
		expect(frames[3].lines).toEqual([10, 110, 8, 108]);
		expect(frames[5].lines).toEqual([1, 101, 14, 114, 8, 108, 0, 100]);
		expect(frames[9].curves[4]).toBeCloseTo(1 + 170.168255, 4);
		expect(frames[10].curves[4]).toBeCloseTo(1 + 78.156183, 4);
		expect(order[15]).toEqual([11, 10, 15, 2, 0, 3, 5]);
		expect(frames[15].curves.slice(4, 8)).toEqual([11, 111, 10, 110]);
	});

	it("tests both pixel deltas against the selection anchor, not the last frame", () => {
		const draw = playback({ texture: 0 });
		expect(draw().rects).toEqual([]);
		const moved = draw({ pose: skeleton({ dx: -0.5, dy: 30 }) });
		expect(moved.lines).toEqual([]);
		expect(moved.curves).toEqual([]);
		expect(moved.rects).toEqual(moved.coords);
		expect(moved.rects.slice(0, 4)).toEqual([10, 110, 9.5, 140]);
		const far = draw({ pose: skeleton({ dx: 1, dy: 31 }) });
		expect(far.rects).toEqual([]);
		expect(far.coords.slice(0, 4)).toEqual([10, 110, 11, 141]);
		expect(draw({ pose: skeleton({ dx: 1 }) }).rects).toEqual([]);
	});

	it("drops both edges of a hidden joint without joining its neighbors", () => {
		const draw = playback({ texture: 1 });
		const first = draw();
		expect(first.lines).toHaveLength(6 * 4);
		expect(first.curves).toHaveLength(6 * 8);
		const pose = skeleton();
		pose.points[4].score = 0;
		pose.points[0].valid = false;
		const hidden = draw({ pose });
		expect(hidden.coords).toHaveLength(5 * 4);
		expect(hidden.lines).toEqual(first.lines.slice(8, -4));
		expect(hidden.curves).toEqual(first.curves.slice(16, -8));
		expect(draw()).toEqual(first);
	});

	it("waits for the next selection boundary after losing the primary skeleton", () => {
		const draw = playback();
		expect(draw().coords).toHaveLength(28);
		expect(draw({ pose: null })).toEqual(empty);
		for (let tick = 2; tick < 15; tick++) expect(draw()).toEqual(empty);
		expect(draw().coords).toHaveLength(28);
	});

	it("requires two eligible points and clamps the draw to available joints", () => {
		expect(playback({ count: 0 })()).toEqual(empty);
		expect(playback({ count: 1 / 18 })()).toEqual(empty);
		const pose = skeleton();
		for (const point of pose.points.slice(2)) point.score = -1;
		const draw = playback({ count: 1, texture: 1 });
		expect(draw({ pose }).coords).toHaveLength(8);
		expect(draw().lines).toHaveLength(4);
		expect(playback({ count: 1, texture: 1 })().curves).toHaveLength(17 * 8);
	});
});
