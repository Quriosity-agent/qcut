// @vitest-environment node
import { describe, expect, it } from "vitest";
import { BODY_PAIRS } from "../qcut-independent-effect/body-pair-presets.js";
import {
	orbitMotion,
	dancerMotion,
} from "../qcut-independent-effect/body-pair-motion.js";
import { bodyPairGraph } from "../qcut-independent-effect/body-pair.js";
import {
	requiresBodyPose,
	matteOptions,
} from "../qcut-independent-effect/vision-capture.js";
import { effectControls } from "../qcut-independent-effect/profiles.js";

function subject({ x = 0.3, y = 0.6, score = 1, edge = 0.5 } = {}) {
	return {
		rect: { x: 0, y: 0, width: edge, height: edge },
		points: Array.from({ length: 18 }, () => ({ x, y, score, valid: true })),
	};
}

function dancer({ values = [0.33, 0.5, 1] } = {}) {
	const profile = BODY_PAIRS.find((p) => p.layout === "dancer");
	if (!profile) throw new Error("Missing dance scene");
	return dancerMotion({ profile, width: 540, height: 960, values });
}

function orbit({ values = [1 / 3, 0.5, 0.5, 0.75] } = {}) {
	const profile = BODY_PAIRS.find((p) => p.layout === "orbit");
	if (!profile) throw new Error("Missing orbit scene");
	return orbitMotion({ profile, width: 540, height: 960, values });
}

describe("paired body overlays", () => {
	it("holds the authored position until the first pose and keeps both strip clocks running", () => {
		const scene = dancer({ values: [1, 0, 0.6] });
		scene.update({ seconds: 0.5, pose: null });
		expect(scene.mix()).toEqual([2.5, 0.6]);
		expect(scene.transform({ index: 0 })[1]).toBe(0.6);
		expect(scene.indices()).toEqual([8, 8]);
		scene.update({ seconds: 1, pose: null });
		expect(scene.indices()).toEqual([4, 16]);
	});
	it("projects through the five valid samples with a fixed warmup denominator", () => {
		const scene = dancer();
		const p = subject();
		const norm = 1 + 0.99 + 0.99 ** 2 + 0.99 ** 3 + 0.99 ** 4;
		scene.update({ seconds: 0, pose: p });
		const first = scene.transform({ index: 0 });
		expect(first[3]).toBeCloseTo(norm * 0.21, 8);
		scene.update({ seconds: 0.1, pose: null });
		expect(scene.transform({ index: 0 })).toEqual(first);
		for (const seconds of [0.2, 0.3, 0.4, 0.5])
			scene.update({ seconds, pose: p });
		expect(scene.transform({ index: 0 })[3]).toBeCloseTo(0.21, 8);
		expect(scene.transform({ index: 1 })[3]).toBeCloseTo(0.0588, 8);
		scene.update({ seconds: 0.6, pose: subject({ edge: 0.25 }) });
		expect(scene.transform({ index: 0 })[3]).toBeCloseTo(
			(0.42 * norm) / (2 * norm + 2),
			8
		);
	});
	it("weights the hips more than the neck and releases a low confidence joint", () => {
		const scene = dancer();
		const p = subject({ x: 0.25, y: 0.25 });
		p.points[8].x = 0.75;
		p.points[11].x = 0.75;
		scene.update({ seconds: 0, pose: p });
		expect(scene.transform({ index: 1 })[0]).toBeCloseTo(0.55);
		p.points[8].score = 0.4;
		scene.update({ seconds: 0.1, pose: p });
		expect(scene.transform({ index: 1 }).slice(0, 2)).toEqual([0.5, 0.5]);
	});
	it.each([
		{ frame: 200, expected: [22, 22] },
		{ frame: 400, expected: [46, 46] },
		{ frame: 600, expected: [68, 69] },
		{ frame: 1200, expected: [49, 50] },
		{ frame: 2000, expected: [53, 53] },
	])("keeps the fractional loop seek at 24 fps on frame $frame", ({
		frame,
		expected,
	}) => {
		const motion = orbit({ values: [] });
		motion.update({ seconds: frame / 24, pose: null });
		expect(motion.indices()).toEqual(expected);
	});
	it("separates the orbit strips and hides each on its own end boundary", () => {
		const s = orbit();
		s.update({ seconds: 0, pose: subject() });
		expect(s.transform({ index: 0 })[2]).toBe(0);
		s.update({ seconds: 2.95, pose: subject() });
		expect(s.transform({ index: 1 })[2]).toBeGreaterThan(0);
		s.update({ seconds: 3, pose: null });
		expect(s.transform({ index: 0 })[2]).toBeGreaterThan(0);
		expect(s.transform({ index: 1 })[2]).toBe(0);
		s.update({ seconds: 3.75, pose: null });
		expect(s.transform({ index: 1 })[2]).toBeGreaterThan(0);
	});
	it("follows horizontal position while preserving the initial vertical origin", () => {
		const s = orbit();
		s.update({ seconds: 0.25, pose: subject() });
		s.update({ seconds: 0.5, pose: subject({ x: 0.65, y: 0.2 }) });
		const first = s.transform({ index: 0 }),
			second = s.transform({ index: 1 });
		expect(first[0]).toBeCloseTo(0.65);
		expect(first[1]).toBeCloseTo(0.6 - (0.125 * 0.5 * 24) / 88);
		expect(second[1]).toBeCloseTo(0.6 + (0.05 * 0.5 * 24) / 88);
		expect(second[4]).toBe(0.75);
		s.update({ seconds: 0.75, pose: subject({ score: 0.8 }) });
		expect(s.transform({ index: 0 }).slice(0, 2)).toEqual(first.slice(0, 2));
	});
	it("does not arm tracking late when the initial visible pose is missing", () => {
		const s = orbit();
		s.update({ seconds: 0.25, pose: null });
		s.update({ seconds: 0.5, pose: subject() });
		expect(s.transform({ index: 0 })[0]).toBe(0.5);
		s.update({ seconds: 0, pose: null });
		s.update({ seconds: 0.25, pose: subject() });
		expect(s.transform({ index: 0 })[0]).toBeCloseTo(0.3);
	});
	it("retains measured perspective through missing detections", () => {
		const s = orbit();
		const p = subject();
		p.points[11].x += 0.414715 / 1.6;
		s.update({ seconds: 0.25, pose: p });
		expect(
			s.transform({ index: 0 })[3] / (1 + (0.4 * 0.25 * 24) / 88)
		).toBeCloseTo(1.355844, 4);
		s.update({ seconds: 0.5, pose: null });
		expect(
			s.transform({ index: 1 })[3] / (1 + (0.1 * 0.5 * 24) / 88)
		).toBeCloseTo(1.355844, 4);
	});
	it.each(
		BODY_PAIRS
	)("routes both streams and preserves frame bounds for $name", (profile) => {
		const values = effectControls({ profile }).map((c) => c.defaultValue);
		const options = {
			profile,
			width: 1080,
			height: 1920,
			values,
			shaders: [Buffer.alloc(0), Buffer.alloc(0)],
		};
		expect(requiresBodyPose({ profile })).toBe(true);
		expect(() => bodyPairGraph(options)).toThrow(/skeleton/);
		const scene = bodyPairGraph({ ...options, readPose: () => null });
		expect(scene.passes).toHaveLength(3);
		const start = profile.requiresMatte ? -2 : -1;
		for (const i of [0, 1]) {
			const layer = scene.passes[i];
			expect(layer.inputs._MainTex).toBe(start - i);
			if (profile.requiresMatte) {
				expect(matteOptions({ profile })).toEqual({
					backend: "portrait-effect",
					short: 360,
				});
				expect(layer.inputs.u_Matting).toBe(-1);
				expect(layer.source).toContain("inverse(mat2(");
			} else expect(layer.inputs.u_Matting).toBeUndefined();
		}
		for (const frame of [0, 1, 3, 20, 97, 131, 3403, 60249]) {
			scene.update({ seconds: (frame * 1001) / 30000 });
			const indices = scene.indices();
			expect(indices).toHaveLength(2);
			for (const i of [0, 1]) {
				expect(indices[i]).toBeGreaterThanOrEqual(0);
				expect(indices[i]).toBeLessThan(profile.streams[i].strips[0].frames);
			}
		}
	});
});
