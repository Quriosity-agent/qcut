import { describe, expect, it } from "vitest";
import {
	focusPlacement,
	focusPlateMaterial,
} from "../qcut-independent-effect/face-focus-plate.js";
import { FOCUS_PLATE } from "../qcut-independent-effect/face-focus-plate-preset.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";

const controls = [0.5, 0.6, 0.6, 1, 0.2];

describe("人物聚焦 upper video plate", () => {
	it("matches the package's neutral size, roll-plane pivot and alpha controls", () => {
		expect([
			FOCUS_PLATE.defaultValue,
			FOCUS_PLATE.secondaryDefault,
			...(FOCUS_PLATE.extraControls ?? []).map((v) => v.defaultValue),
		]).toEqual(controls);
		expect(focusPlacement({ controls, aspect: 9 / 16 })).toMatchObject({
			scale: 7.6,
			offset: [0, 2 / 9, 1],
			intensity: 1,
			background: 0.2,
		});
	});
	it("applies horizontal and vertical tuning before the roll projection", () => {
		const adjusted = focusPlacement({
			controls: [0.35, 0.625, 0.65, 0.4, 0.28],
			aspect: 3 / 4,
		});
		expect(adjusted.scale).toBeCloseTo(5.32);
		expect(adjusted.offset[0]).toBeCloseTo(1);
		expect(adjusted.offset[1]).toBeCloseTo(-5 / 3);
		expect(adjusted.intensity).toBe(0.4);
		expect(adjusted.background).toBe(0.28);
	});
	it.each([
		[9 / 16, 0.55, 1],
		[3 / 4, 0.55, 1],
		[1, 0.56, 2],
		[4 / 3, 0.75, 2],
		[16 / 9, 1, 2],
	])("resolves the authored aperture for aspect %d", (aspect, aperture, crop) => {
		expect(focusPlacement({ controls, aspect })).toMatchObject({
			aperture,
			crop,
		});
	});
	it("projects a roll-only quad and clears the aperture when tracking is lost", () => {
		const size = { width: 180, height: 240 };
		const graph = layerGraph(size);
		const shaders = Array.from({ length: 3 }, () =>
			Buffer.from("void main(){}")
		);
		const update = focusPlateMaterial({ ...size, graph, shaders, controls });
		expect(graph.passes.map((p) => p.inputs)).toEqual([
			{ u_seqTexture: -1 },
			{ u_seqTexture: 1 },
			{ sourceImage: 0, focusMask: 2 },
		]);
		expect(graph.passes[2].uniforms).toEqual({ intensity: 1, background: 0.2 });
		const column = (i: number) =>
			graph
				.timing({ seconds: 0, duration: 1, time: 0 })
				.readFloatLE(graph.clockSlots * 32 + 4 * i);
		const camera = [0, 0, 1, 0, 1, 0, -1, 0, 0, 0, 0, -16];
		update({ sample: { points: [], camera } });
		expect(column(0)).toBeCloseTo(32 / 9);
		expect(column(3)).toBeCloseTo(0);
		expect(column(13)).toBeCloseTo(16 / 27);
		expect(column(15)).toBeCloseTo(15);
		update({ sample: null });
		expect(column(0)).toBe(0);
		expect(column(12)).toBeGreaterThan(column(15));
	});
	it("rejects partial and nonfinite adjustment sets", () => {
		for (const values of [[], [...controls.slice(0, -1), Number.NaN]]) {
			expect(() => focusPlacement({ controls: values, aspect: 1 })).toThrow(
				"Invalid focus plate controls."
			);
		}
	});
});
