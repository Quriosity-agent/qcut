// @vitest-environment node
import { describe, expect, it } from "vitest";
import { BODY_TECH } from "../qcut-independent-effect/body-tech-presets.js";
import {
	techMotion,
	type TechProfile,
} from "../qcut-independent-effect/body-tech-motion.js";
import { bodyTechGraph } from "../qcut-independent-effect/body-tech.js";
import {
	requiresBodyCamera,
	requiresBodyPose,
	matteOptions,
} from "../qcut-independent-effect/vision-capture.js";

function select({ layout }: { layout: TechProfile["layout"] }) {
	const profile = BODY_TECH.find((item) => item.layout === layout);
	if (!profile) throw new Error("Expected an anchored tech effect.");
	return profile;
}
function sample({ x = 0.25, y = 0.75, score = 0.9 } = {}) {
	return {
		rect: { x: 0, y: 0, width: 0.5, height: 0.5 },
		points: Array.from({ length: 18 }, () => ({ x, y, score, valid: true })),
	};
}
const timing = { aspect: 16 / 9, values: [1 / 3] };
describe("tracked neon overlays", () => {
	it.each([
		{ layout: "cyber", frame: 600, expected: [6, 5] },
		{ layout: "cyber", frame: 2160, expected: [4, 3] },
		{ layout: "cyber", frame: 2400, expected: [25, 20] },
		{ layout: "ring", frame: 1280, expected: [0, 20] },
		{ layout: "ring", frame: 2120, expected: [0, 11] },
		{ layout: "ring", frame: 2520, expected: [0, 26] },
		{ layout: "ring", frame: 2960, expected: [26, 2] },
		{ layout: "ring", frame: 3360, expected: [0, 17] },
	] as const)("preserves fractional $layout clip seeks at 24 fps frame $frame", ({
		layout,
		frame,
		expected,
	}) => {
		const motion = techMotion({
			aspect: 16 / 9,
			profile: select({ layout }),
			values: [0.33],
		});
		motion.update({ seconds: frame / 24, pose: null });
		expect(motion.indices()).toEqual(expected);
	});
	it.each(BODY_TECH)("uses only the required inputs for $name", (profile) => {
		expect(requiresBodyPose({ profile })).toBe(true);
		expect(requiresBodyCamera({ profile })).toBe(false);
		expect(matteOptions({ profile })).toEqual({
			backend: "portrait-effect",
			short: 360,
		});
		const graph = bodyTechGraph({
			profile,
			width: 1080,
			height: 1920,
			values: [],
			shaders: profile.shaders.map(() =>
				Buffer.from(
					"varying vec2 uv0; void main(){gl_FragColor=vec4(uv0,0.,1.);}"
				)
			),
		});
		expect(
			graph.passes.filter((pass) => pass.enabledSlot !== undefined)
		).toHaveLength(profile.layout === "pulse" ? 0 : 2);
		const frame = { seconds: 0.3, duration: 6, time: 0.3 };
		graph.update(frame);
		expect(graph.timing(frame).length).toBeGreaterThan(0);
		expect(graph.indices()).toHaveLength(profile.streams.length);
	});
	it("follows X while retaining the first reliable Y for the masked pulse", () => {
		const motion = techMotion({
			...timing,
			profile: select({ layout: "pulse" }),
		});
		motion.update({ seconds: 0.1, pose: sample() });
		expect(motion.indices()).toEqual([2]);
		motion.update({ seconds: 0.2, pose: sample({ x: 0.75, y: 0.1 }) });
		expect(motion.transform({ index: 0 }).slice(0, 2)).toEqual([0.75, 0.75]);
		motion.update({ seconds: 0.561, pose: null });
		expect(motion.transform({ index: 0 })[2]).toBe(0);
		motion.update({ seconds: 1.72, pose: null });
		expect(motion.mix()[1]).toBe(0);
		motion.update({ seconds: 1.721, pose: null });
		expect(motion.mix()[1]).toBe(1);
		motion.update({ seconds: 2.2, pose: null });
		expect(motion.mix()[1]).toBe(0);
		expect(motion.indices()).toEqual([2]);
	});
	it("does not start following a late detection until the next cycle", () => {
		const motion = techMotion({
			...timing,
			profile: select({ layout: "cyber" }),
		});
		motion.update({ seconds: 0.1, pose: sample({ score: 0.8 }) });
		motion.update({ seconds: 0.2, pose: sample() });
		expect(motion.transform({ index: 1 }).slice(0, 2)).toEqual([0.5, 0.5]);
		expect(motion.glitch()).toBe(false);
		motion.update({ seconds: 0.201, pose: null });
		expect(motion.glitch()).toBe(true);
		expect(motion.glitchTime()[0]).toBeCloseTo(0.402);
		motion.update({ seconds: 1.3, pose: null });
		expect(motion.transform({ index: 0 })[2]).toBe(0);
		expect(motion.transform({ index: 1 })[2]).toBeGreaterThan(0);
		motion.update({ seconds: 2.2, pose: null });
		expect(motion.transform({ index: 1 })[2]).toBe(0);
		motion.update({ seconds: 3.25, pose: sample() });
		expect(motion.transform({ index: 1 }).slice(0, 2)).toEqual([0.25, 0.5]);
		expect(motion.indices()).toEqual([5, 4]);
	});
	it("overlaps the charge with the ring, then glitches for 300ms", () => {
		const motion = techMotion({
			...timing,
			profile: select({ layout: "ring" }),
		});
		motion.update({ seconds: 0.99, pose: null });
		expect(motion.transform({ index: 1 })[2]).toBe(0);
		motion.update({ seconds: 1.1, pose: sample() });
		expect(motion.indices()).toEqual([26, 2]);
		expect(motion.transform({ index: 1 }).slice(0, 2)).toEqual([0.25, 0.75]);
		motion.update({ seconds: 1.292, pose: null });
		expect(motion.glitch()).toBe(true);
		expect(motion.transform({ index: 0 })[2]).toBe(0);
		motion.update({ seconds: 1.592, pose: null });
		expect(motion.glitch()).toBe(false);
		motion.update({ seconds: 2.3, pose: null });
		expect(motion.transform({ index: 1 })[2]).toBe(0);
		motion.update({ seconds: 3.3, pose: null });
		expect(motion.indices()[0]).toBe(2);
	});
});
