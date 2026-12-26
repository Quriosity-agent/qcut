// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	negativeFrame,
	negativeMaterial,
} from "../qcut-independent-effect/face-negative.js";
import {
	counterRotation,
	spiritClock,
	spiritMaterial,
} from "../qcut-independent-effect/face-spirit.js";
import { PANEL_PROFILES } from "../qcut-independent-effect/face-panel-presets.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { matteOptions } from "../qcut-independent-effect/vision-capture.js";

const canvas = { width: 480, height: 640 };
const pose = {
	points: Array.from({ length: 106 }, () => ({ x: 240, y: 320 })),
	camera: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, -16],
};
describe("face projected panels", () => {
	it("keeps same-name negative effects distinct and retains different lookup sizes", () => {
		const negative = PANEL_PROFILES.find((p) => p.layout === "negative");
		expect(negative?.effectId).toBe("7399498016597593384");
		expect(negative?.images.map((p) => p.height)).toEqual([650, 700, 700, 700]);
		expect(negative?.streams).toHaveLength(0);
	});
	it("seeks the color lookup with preroll and moves the placement without it", () => {
		expect(negativeFrame({ seconds: 0, speed: 0.33 })).toEqual({
			pose: 0,
			lookup: 3,
		});
		expect(negativeFrame({ seconds: 1 / 24, speed: 0.33 })).toEqual({
			pose: 0,
			lookup: 0,
		});
		expect(negativeFrame({ seconds: 0.5, speed: 1 })).toEqual({
			pose: 3,
			lookup: 0,
		});
		expect(negativeFrame({ seconds: 0.5, speed: 0 }).pose).toBe(1);
		expect(() => negativeFrame({ seconds: NaN, speed: 1 })).toThrow();
	});
	it("clears the last negative projection on loss", () => {
		const graph = layerGraph(canvas);
		const update = negativeMaterial({
			...canvas,
			graph,
			controls: [0.4, 0.33],
		});
		const timing = () => graph.timing({ seconds: 0, time: 0, duration: 2 });
		const empty = timing();
		update({ seconds: 0, sample: pose });
		expect(timing()).not.toEqual(empty);
		update({ seconds: 0, sample: null });
		expect(timing()).toEqual(empty);
	});
	it("uses the small portrait matte and holds the transparent last frame", () => {
		const spirit = PANEL_PROFILES.find((p) => p.layout === "spirit");
		if (!spirit) throw new Error("Missing spirit panel.");
		expect(matteOptions({ profile: spirit })).toEqual({
			backend: "portrait",
			short: 128,
		});
		expect(spiritClock({ seconds: 8 / 24, speed: 0.33 }).index).toBe(9);
		expect(spiritClock({ seconds: 1.75, speed: 0.33 })).toEqual({
			index: 29,
			shift: 1,
		});
		expect(spiritClock({ seconds: 0.25, speed: 0.33 }).shift).toBeCloseTo(
			0.00426953658,
			7
		);
		expect(spiritClock({ seconds: 1.33, speed: 0.33 }).shift).toBeLessThan(1);
		expect(spiritClock({ seconds: 1.33, speed: 1 }).shift).toBe(1);
	});
	it("counter-rotates the previous camera in the scene's Euler order", () => {
		const basis = counterRotation({
			axes: [
				[0, 1, 0],
				[-1, 0, 0],
				[0, 0, 1],
			],
		});
		expect(basis[0][1]).toBeCloseTo(-1);
		expect(basis[1][0]).toBeCloseTo(1);
		expect(basis[2][2]).toBeCloseTo(1);
	});
	it("advances the two layers together while allowing silhouette-only frames", () => {
		const graph = layerGraph(canvas);
		const update = spiritMaterial({
			...canvas,
			graph,
			controls: [0.33, 0.6, 1],
			shaders: Array(4).fill(Buffer.from("void main(){}")),
		});
		expect(update({ sample: pose, seconds: 0 })).toEqual([0, 0]);
		expect(update({ sample: { points: [] }, seconds: 0.5 })).toEqual([14, 14]);
		expect(graph.passes.map((pass) => pass.inputs)).toEqual([
			{ leftGhost: -1, rightGhost: -2 },
			{ inputTexture: 0, mattingTexture: -3 },
			{ inputTexture: 0, soulTexture: 2, ghostTexture: 1 },
		]);
	});
});
