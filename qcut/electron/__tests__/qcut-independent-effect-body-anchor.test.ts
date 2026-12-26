import { describe, expect, it } from "vitest";
import { bodyAnchorGraph } from "../qcut-independent-effect/body-anchor.js";
import {
	bodyFrameTime,
	createBodyMotion,
} from "../qcut-independent-effect/body-anchor-motion.js";
import {
	BODY_ANCHORS,
	type BodyAnchor,
} from "../qcut-independent-effect/body-anchor-presets.js";
import type { BodyPose } from "../qcut-independent-effect/effect-pose.js";
import { effectControls } from "../qcut-independent-effect/profiles.js";

function rig({ layout }: { layout: BodyAnchor["layout"] }) {
	const profile = BODY_ANCHORS.find((p) => p.layout === layout);
	if (!profile) throw new Error("Missing body layout");
	return profile;
}
const canvas = { width: 1080, height: 1920, frameRate: 4, values: [] };
function target({
	front = true,
	valid = true,
	x = 0.25,
	y = 0.75,
} = {}): BodyPose {
	return {
		rect: { x: 0, y: 0, width: 0.5, height: 0.75 },
		points: Array.from({ length: 18 }, (_, i) => ({
			x: i === 5 ? (front ? 0.75 : 0.125) : x,
			y,
			score: 0.875,
			valid,
		})),
	};
}

describe("body sequence sampling", () => {
	it("keeps the independent timeline quantization at the 200 ms boundary", () => {
		expect(bodyFrameTime({ seconds: 0, frameRate: 24 })).toBe(0);
		expect(bodyFrameTime({ seconds: 1 / 24, frameRate: 24 })).toBeCloseTo(
			0.083334,
			12
		);
		expect(bodyFrameTime({ seconds: 2 / 24, frameRate: 24 })).toBeCloseTo(
			0.124999,
			12
		);
		const run = createBodyMotion({
			...canvas,
			profile: rig({ layout: "butterfly" }),
			frameRate: 10,
		});
		expect(run({ seconds: 0.1, pose: null }).clock[2]).toBe(0);
		expect(run({ seconds: 0.2, pose: null }).indices).toEqual([1]);
	});
	it.each([
		{ seconds: -1, frameRate: 24 },
		{ seconds: 0, frameRate: 0 },
		{ seconds: NaN, frameRate: 4 },
		{ seconds: 0, frameRate: Infinity },
	])("rejects invalid body clocks", (args) => {
		expect(() => bodyFrameTime(args)).toThrow(RangeError);
	});
	it.each([
		{ frameRate: 2, indices: [0, 12, 13, 3, 13, 3, 13, 3] },
		{ frameRate: 4, indices: [0, 4, 8, 12, 13, 17, 13, 17] },
		{ frameRate: 5, indices: [0, 3, 6, 9, 12, 13, 16, 13] },
	])("matches measured butterfly holds at $frameRate fps", ({
		frameRate,
		indices,
	}) => {
		const run = createBodyMotion({
			...canvas,
			frameRate,
			profile: rig({ layout: "butterfly" }),
		});
		expect(
			indices.map(
				(_, i) => run({ seconds: i / frameRate, pose: null }).indices[0]
			)
		).toEqual(indices);
	});
	it("keeps the held wings stable at 24 fps", () => {
		const run = createBodyMotion({
			...canvas,
			profile: rig({ layout: "butterfly" }),
			frameRate: 24,
		});
		for (let i = 24; i < 84; i++)
			expect(run({ seconds: i / 24, pose: null }).indices[0]).toBe(13);
	});
	it("plays stars after the heart layer, then returns to the body", () => {
		const run = createBodyMotion({
			...canvas,
			profile: rig({ layout: "heart" }),
		});
		const frames = Array.from({ length: 19 }, (_, i) =>
			run({ seconds: i / 4, pose: null })
		);
		expect(frames[5].indices).toEqual([15, 0]);
		expect(frames[6].indices).toEqual([0, 2]);
		expect(frames[7].indices).toEqual([0, 6]);
		expect(
			frames.slice(6, 12).every((f) => f.overlay && f.clock[2] === 0)
		).toBe(true);
		expect(frames[12].overlay).toBe(false);
		expect(frames[16].clock[2]).toBeGreaterThan(0);
	});
	it("programs both ray sequences at minimum and maximum speed", () => {
		const profile = rig({ layout: "totem" });
		const normal = createBodyMotion({ ...canvas, profile });
		expect(normal({ seconds: 1.5, pose: null }).indices).toEqual([19, 3]);
		const fast = createBodyMotion({ ...canvas, profile, values: [1] });
		expect(fast({ seconds: 0.5, pose: null }).indices).toEqual([16, 4]);
		const slow = createBodyMotion({ ...canvas, profile, values: [0] });
		expect(slow({ seconds: 0.75, pose: null }).indices).toEqual([4, 0]);
	});
	it("holds rather than wraps a fast flame while the layer is visible", () => {
		const update = createBodyMotion({
			...canvas,
			profile: rig({ layout: "blaze" }),
			values: [1],
		});
		expect(update({ seconds: 0.75, pose: null }).indices).toEqual([21]);
		expect(update({ seconds: 1.5, pose: null }).clock[2]).toBe(0);
	});
});

describe("body attachment and visibility", () => {
	it("distinguishes no skeleton, an unavailable joint and retained transforms", () => {
		const update = createBodyMotion({
			...canvas,
			profile: rig({ layout: "angel" }),
		});
		const rest = update({ seconds: 0, pose: null });
		expect(rest.clock[2]).toBeGreaterThan(0);
		const visible = update({ seconds: 0.25, pose: target() });
		expect(visible.clock.slice(0, 2)).toEqual([0.25, 0.75]);
		expect(visible.clock[4]).toBe(0);
		const retained = update({ seconds: 0.5, pose: null });
		expect(retained.clock.slice(0, 4)).toEqual(visible.clock.slice(0, 4));
		expect(retained.clock[4]).toBe(1);
		expect(
			update({ seconds: 0.75, pose: target({ valid: false }) }).clock[2]
		).toBe(0);
		expect(update({ seconds: 1, pose: null }).clock[2]).toBe(0);
		expect(
			update({ seconds: 1.25, pose: target({ front: false }) }).clock[4]
		).toBe(1);
	});
	it("applies the world scale only when the sun starts on a valid parent", () => {
		const profile = rig({ layout: "sun" });
		const atStart = createBodyMotion({ ...canvas, profile });
		expect(atStart({ seconds: 0, pose: target() }).clock[2]).toBe(0);
		expect(atStart({ seconds: 0.25, pose: target() }).clock[2]).toBe(0);
		const later = createBodyMotion({ ...canvas, profile });
		const size = later({ seconds: 0, pose: null }).clock[2];
		expect(size).toBeGreaterThan(0);
		const moved = later({ seconds: 0.25, pose: target() });
		expect(moved.clock[0]).toBe(0.25);
		expect(moved.clock[2]).toBe(size);
	});
	it("applies size, hue and vertical offset in catalog order", () => {
		const profile = rig({ layout: "butterfly" });
		const pose = target();
		const normal = createBodyMotion({ ...canvas, profile });
		const custom = createBodyMotion({
			...canvas,
			profile,
			values: [0.9, 1, 0.2],
		});
		normal({ seconds: 0, pose });
		custom({ seconds: 0, pose });
		const a = normal({ seconds: 0.25, pose }).clock,
			b = custom({ seconds: 0.25, pose }).clock;
		expect(b[5]).toBe(0.2);
		expect(b[2] / a[2]).toBeCloseTo(1.5);
		expect(b[1] - a[1]).toBeCloseTo((0.4 * 0.6875) / 2);
	});
	it.each(
		BODY_ANCHORS
	)("keeps all $name indices in range and defaults explicit", (profile) => {
		const controls = effectControls({ profile });
		const run = createBodyMotion({ ...canvas, profile });
		const explicit = createBodyMotion({
			...canvas,
			profile,
			values: controls.map((c) => c.defaultValue),
		});
		const pose = target();
		for (let t = 0; t < 40; t++) {
			const frame = { seconds: t / 4, pose };
			const result = run(frame);
			expect(result).toEqual(explicit(frame));
			expect(result.clock.every(Number.isFinite)).toBe(true);
			expect(result.indices).toHaveLength(profile.streams.length);
			for (const [i, index] of result.indices.entries()) {
				expect(index).toBeGreaterThanOrEqual(0);
				expect(index).toBeLessThan(profile.streams[i].strips[0].frames);
			}
		}
	});
	it("rejects missing pose and dual-camera inputs", () => {
		const setup = {
			...canvas,
			profile: rig({ layout: "heart" }),
			shaders: [Buffer.alloc(0)],
		};
		expect(() => bodyAnchorGraph(setup)).toThrow(/skeleton/);
		expect(() => bodyAnchorGraph({ ...setup, readPose: () => null })).toThrow(
			/camera/
		);
	});
});

describe("joint overlays", () => {
	it("keeps the heart above the matte and loops with a one-second gap", () => {
		const profile = rig({ layout: "broken" });
		const run = createBodyMotion({ ...canvas, profile });
		expect(profile.requiresMatte).toBe(false);
		expect(run({ seconds: 0, pose: null }).clock[2]).toBe(0);
		const first = run({ seconds: 0.25, pose: null });
		expect(first.indices).toEqual([4]);
		expect(first.clock[4]).toBe(1);
		expect(first.clock[1]).toBeCloseTo(0.55271091, 6);
		expect(run({ seconds: 2.25, pose: null }).clock[2]).toBe(0);
		expect(run({ seconds: 3.25, pose: null })).toEqual(first);
	});
	it("attaches the tail to the left hip, with its center offset by half a width", () => {
		const profile = rig({ layout: "tail" });
		const run = createBodyMotion({ ...canvas, profile });
		const human = target();
		const pose = {
			...human,
			points: human.points.map((p, i) =>
				i === 11 ? { ...p, x: 0.7, y: 0.2 } : p
			),
		};
		expect(run({ seconds: 0, pose }).clock[2]).toBe(0);
		const { clock, indices } = run({ seconds: 0.25, pose });
		expect(indices).toEqual([8]);
		expect(clock[0]).toBeCloseTo(0.7 + clock[2] / 4);
		expect(clock[1]).toBeCloseTo(0.2 + (0.2 * 0.6875) / 2);
		expect(clock[4]).toBe(0);
		expect(run({ seconds: 1.25, pose: null }).indices).toEqual([3]);
	});
});
