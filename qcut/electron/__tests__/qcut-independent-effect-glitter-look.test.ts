import { describe, it, expect } from "vitest";
import {
	gothicFlash,
	gothicGrid,
} from "../qcut-independent-effect/face-look-glitter.js";
import { ANGEL_LOOK } from "../qcut-independent-effect/face-look-angel.js";
import { GOTHIC_LOOK } from "../qcut-independent-effect/face-look-gothic.js";
import { lookAssets } from "../qcut-independent-effect/face-look.js";

describe("Portrait glints", () => {
	it("retains the 1.5 s loop and the four subframe flashes", () => {
		for (const seconds of [0, 0.1, 0.2, 0.3, 1.5, 1.62, 4.82])
			expect(gothicFlash({ seconds })).toBe(true);
		for (const seconds of [-1, 0.075, 0.19, 0.28, 0.4, 1.49, 2.54])
			expect(gothicFlash({ seconds })).toBe(false);
	});
	it("builds a stable subset of the 30 × 30 tiles with bounded quad indices", () => {
		const grid = gothicGrid();
		const vertices = grid.points.length / 16;
		const indices = Array.from(
			new Uint16Array(
				grid.indices.buffer,
				grid.indices.byteOffset,
				grid.indices.length / 2
			)
		);
		expect(vertices / 4).toBeGreaterThan(300);
		expect(vertices / 4).toBeLessThan(405);
		expect(indices).toHaveLength((vertices / 4) * 6);
		expect(Math.max(...indices)).toBe(vertices - 1);
		expect(indices.slice(0, 6)).toEqual([0, 1, 3, 1, 2, 3]);
		expect(grid.points.equals(gothicGrid().points)).toBe(true);
	});
	it("checks material slots before allocating textures", async () => {
		expect(ANGEL_LOOK.files).toHaveLength(13);
		expect(GOTHIC_LOOK.files).toHaveLength(9);
		await expect(
			lookAssets({ profile: { ...ANGEL_LOOK, files: [] } })
		).resolves.toBeUndefined();
		await expect(
			lookAssets({ profile: { ...GOTHIC_LOOK, images: [] } })
		).resolves.toBeUndefined();
	});
});
