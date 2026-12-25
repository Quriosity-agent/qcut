// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	type Basis,
	projectFaceProps,
} from "../qcut-independent-effect/face-prop-transform.js";
import { FACE_LAYERS } from "../qcut-independent-effect/lumi-face-layers.js";

function plane({ axes }: { axes: Basis }) {
	const profile = FACE_LAYERS.find(({ name }) => name === "宕机中");
	if (!profile) throw new Error("Missing roll-space fixture");
	const [projected] = projectFaceProps({
		profile,
		camera: {
			axes,
			origin: [-2.37207494, -6.00726933, -17.57674402],
		},
		width: 1080,
		height: 1920,
		values: [],
	});
	return projected;
}

describe("face camera roll", () => {
	it("preserves native scale when pitch, yaw and roll are all present", () => {
		// A 1080x1920 camera capture and the roll-only sprite drawn on the same frame.
		const { rows, depth } = plane({
			axes: [
				[0.93471725, -0.05426113, 0.35122552],
				[0.30520042, 0.62891025, -0.71506971],
				[-0.18208883, 0.77558213, 0.60441381],
			],
		});
		expect(depth[0]).toBeCloseTo(0);
		expect(depth[1]).toBeCloseTo(0);
		expect(depth[2]).toBeCloseTo(16.5767441, 5);
		for (const [u, v] of [
			[0, 0],
			[1, 0],
			[0, 1],
			[-1, -1],
		]) {
			const x = 4.5279603 * u + 0.830755532 * v + 0.496752411;
			const y = -0.467299998 * u + 2.54697776 * v - 9.53844833;
			const sample = ({ index }: { index: number }) =>
				rows[index] * x + rows[index + 1] * y + rows[index + 2] * depth[2];
			const w = sample({ index: 6 });
			expect(sample({ index: 0 }) / w).toBeCloseTo(u, 5);
			expect(sample({ index: 3 }) / w).toBeCloseTo(v, 5);
		}
	});

	it("keeps the projected plane finite at an upside-down pose", () => {
		const { rows } = plane({
			axes: [
				[-1, 0, 0],
				[0, -1, 0],
				[0, 0, 1],
			],
		});
		expect(rows.every(Number.isFinite)).toBe(true);
		expect(rows[0]).toBeLessThan(0);
		expect(rows[4]).toBeLessThan(0);
	});

	it("discards pure pitch without shrinking a front-facing billboard", () => {
		const flat = plane({
			axes: [
				[1, 0, 0],
				[0, 1, 0],
				[0, 0, 1],
			],
		});
		const pitched = plane({
			axes: [
				[1, 0, 0],
				[0, 0, 1],
				[0, -1, 0],
			],
		});
		expect(pitched.rows).toEqual(flat.rows);
	});
});
