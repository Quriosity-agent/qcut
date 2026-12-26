// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	bodySceneMotion,
	type BodyScene,
} from "../qcut-independent-effect/body-scene-motion.js";
import { BODY_SCENES } from "../qcut-independent-effect/body-scene-presets.js";
import { bodySceneGraph } from "../qcut-independent-effect/body-scene.js";
import {
	requiresBodyPose,
	matteOptions,
} from "../qcut-independent-effect/vision-capture.js";
import { effectControls } from "../qcut-independent-effect/profiles.js";

function pose({ x = 0.25, y = 0.75, score = 1 } = {}) {
	return {
		rect: { x: 0, y: 0, width: 0.5, height: 0.5 },
		points: Array.from({ length: 18 }, () => ({ x, y, score, valid: true })),
	};
}
function scene({
	layout,
	values = [],
}: {
	layout: BodyScene["layout"];
	values?: number[];
}) {
	const profile = BODY_SCENES.find((item) => item.layout === layout);
	if (!profile) throw new Error("Unknown scene");
	return bodySceneMotion({ profile, aspect: 16 / 9, frameRate: 4, values });
}

describe("shared torso scene sampling", () => {
	it.each([
		{ layout: "panel", frames: [0, 7, 11, 15, 15, 15, 15, 15] },
		{ layout: "prism", frames: [0, 6, 9, 13, 16, 19, 23, 0] },
		{ layout: "spark", frames: [0, 7, 11, 15, 19, 23, 27, 31] },
	] as const)("uses the measured component speed and cycle for $layout", ({
		layout,
		frames,
	}) => {
		const timeline = scene({ layout });
		const sampled = frames.map((_, i) => {
			timeline.update({ seconds: i / 4, pose: null });
			return timeline.indices()[0];
		});
		expect(sampled).toEqual(frames);
	});
	it("retains the panel on a missing pose but releases a weak torso", () => {
		const panel = scene({ layout: "panel", values: [0.33, 0.6] });
		panel.update({ seconds: 0, pose: null });
		expect(panel.transform()[2]).toBe(0);
		panel.update({ seconds: 0.25, pose: pose() });
		expect(panel.transform().slice(0, 2)).toEqual([0.25, 0.85]);
		panel.update({ seconds: 0.5, pose: null });
		expect(panel.transform().slice(0, 2)).toEqual([0.25, 0.85]);
		panel.update({ seconds: 0.75, pose: pose({ score: 0.8 }) });
		expect(panel.transform().slice(0, 2)).toEqual([0.5, 0.55]);
		panel.update({ seconds: 1, pose: pose({ x: 0.8 }) });
		expect(panel.transform()[2]).toBe(0);
		panel.update({ seconds: 2.5, pose: pose({ x: 0.8 }) });
		expect(panel.transform()[0]).toBeCloseTo(0.8);
	});
	it("advances the color timer only within the measured interval", () => {
		const prism = scene({ layout: "prism" });
		prism.update({ seconds: 0, pose: null });
		expect(prism.mix()).toEqual([13.1958, 0]);
		prism.update({ seconds: 0.25, pose: pose() });
		expect(prism.mix()[0]).toBeCloseTo(13.6933, 6);
		expect(prism.mix()[1]).toBe(1);
		prism.update({ seconds: 1.25, pose: null });
		expect(prism.mix()[1]).toBe(0);
	});
	it.each([
		{ layout: "spark", secondX: 0.75 },
		{ layout: "prism", secondX: 0.5 },
	] as const)("applies the second-frame follow mode for $layout", ({
		layout,
		secondX,
	}) => {
		const m = scene({ layout });
		m.update({ seconds: 0.25, pose: pose() });
		expect(m.transform().slice(0, 2)).toEqual([0.25, 0.75]);
		m.update({ seconds: 0.5, pose: pose({ x: 0.75 }) });
		expect(m.transform().slice(0, 2)).toEqual([secondX, 0.5]);
	});
	it.each(
		BODY_SCENES
	)("checks inputs and samples safely at 29.97 fps for $name", (profile) => {
		const options = {
			profile,
			width: 1080,
			height: 1920,
			frameRate: 30000 / 1001,
			shaders: [Buffer.alloc(0), Buffer.alloc(0)],
			values: effectControls({ profile }).map((c) => c.defaultValue),
		};
		expect(requiresBodyPose({ profile })).toBe(true);
		expect(matteOptions({ profile })).toEqual({
			backend: "portrait-effect",
			short: 360,
		});
		expect(() => bodySceneGraph(options)).toThrow(/skeleton/);
		const graph = bodySceneGraph({ ...options, readPose: () => null });
		const bound = profile.streams[0].strips[0].frames;
		for (const frame of [0, 1, 2, 345, 2160, 3403]) {
			graph.update({ seconds: frame / options.frameRate });
			expect(graph.indices()[0]).toBeGreaterThanOrEqual(0);
			expect(graph.indices()[0]).toBeLessThan(bound);
		}
		expect(graph.passes).toHaveLength(2);
	});
});
