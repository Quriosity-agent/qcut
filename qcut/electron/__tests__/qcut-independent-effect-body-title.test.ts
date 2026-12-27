// @vitest-environment node
import { describe, it, expect } from "vitest";
import { BODY_TITLES } from "../qcut-independent-effect/body-title-presets.js";
import {
	bodyTitleGraph,
	titleMotion,
} from "../qcut-independent-effect/body-title.js";
import { requiresBodyPose } from "../qcut-independent-effect/vision-capture.js";

function pose({ score = 0.9, x = 0.25, y = 0.75 } = {}) {
	return {
		rect: { x: 0, y: 0, width: 0.5, height: 0.5 },
		points: Array.from({ length: 18 }, () => ({ x, y, score, valid: true })),
	};
}
const frame = { width: 1080, height: 1920 };
const [crash, dance] = BODY_TITLES;
describe("torso title sequences", () => {
	it.each(
		BODY_TITLES
	)("opens $name without a matte and addresses the sprite texture", (profile) => {
		expect(requiresBodyPose({ profile })).toBe(true);
		expect(profile.requiresMatte).toBe(false);
		const graph = bodyTitleGraph({
			...frame,
			profile,
			values: [],
			shaders: [Buffer.alloc(0), Buffer.alloc(0)],
		});
		expect(graph.passes[0].inputs).toEqual({ _MainTex: -1 });
		expect(graph.passes[1].inputs._MainTex).toEqual(1);
	});
	it("keeps native rates and the speed of an omitted event", () => {
		const a = titleMotion({ ...frame, profile: crash, values: [] });
		const b = titleMotion({ ...frame, profile: dance, values: [] });
		const c = titleMotion({
			...frame,
			profile: crash,
			values: [0.33, 0.5, 0.5],
		});
		for (const movie of [a, b, c]) movie.update({ seconds: 0.5, pose: pose() });
		expect(a.indices()).toEqual([8]);
		expect(b.indices()).toEqual([12]);
		expect(c.indices()).toEqual([7]);
		expect(a.transform()[3]).toBeCloseTo(1.4);
		expect(c.transform()[3]).toBeCloseTo(0.7);
		a.update({ seconds: 18 / 16, pose: pose() });
		expect(a.transform()[2]).toBe(0);
		a.update({ seconds: 2, pose: null });
		expect(a.transform()[2]).toBe(0);
	});
	it("follows both torso axes for crash and only horizontal motion for dance", () => {
		for (const profile of BODY_TITLES) {
			const motion = titleMotion({
				...frame,
				profile,
				values: [1 / 3, 0.75, 0.5, 0.2],
			});
			motion.update({ seconds: 0, pose: null });
			expect(motion.transform()[2]).toBe(0);
			motion.update({ seconds: 0.1, pose: pose() });
			expect(motion.transform().slice(0, 2)).toEqual([
				0.25,
				profile === crash ? 0.875 : 0.625,
			]);
			motion.update({ seconds: 0.2, pose: pose({ x: 0.75, y: 0.25 }) });
			expect(motion.transform().slice(0, 2)).toEqual([
				0.75,
				profile === crash ? 0.375 : 0.625,
			]);
			expect(motion.transform()[4]).toBe(0.2);
		}
	});
	it("latches a low-confidence start and rearms when seeking to zero", () => {
		const motion = titleMotion({ ...frame, profile: dance, values: [1 / 3] });
		motion.update({ seconds: 0.2, pose: pose({ score: 0.8 }) });
		motion.update({ seconds: 0.5, pose: pose() });
		expect(motion.transform().slice(0, 2)).toEqual([0.5, 0.5]);
		motion.update({ seconds: 0, pose: null });
		motion.update({ seconds: 0.2, pose: pose() });
		expect(motion.transform()[0]).toBe(0.25);
	});
});
