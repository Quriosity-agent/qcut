// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { CubeFace } from "../qcut-independent-effect/cube-projection.js";
import { compositeCube } from "../qcut-independent-effect/cube-raster.js";

function panel({
	slot,
	depth,
	top = 0,
	bottom = 1,
}: {
	slot: number;
	depth: number;
	top?: number;
	bottom?: number;
}): CubeFace {
	return {
		slot,
		depth,
		corners: [
			{ x: 0, y: top, depth },
			{ x: 1, y: top, depth },
			{ x: 1, y: bottom, depth },
			{ x: 0, y: bottom, depth },
		],
	};
}
function pixel({
	r = 0,
	g = 0,
	b = 0,
	a = 255,
}: {
	r?: number;
	g?: number;
	b?: number;
	a?: number;
}) {
	return { width: 1, height: 1, rgba: Uint8Array.of(r, g, b, a) };
}
const bg = pixel({ b: 255 });
const red = pixel({ r: 255 });
const clear = pixel({ a: 0 });
const faces = [1, 2, 3, 4].map((depth, slot) => panel({ slot, depth }));
const inputs = {
	background: bg,
	faces,
	slots: [pixel({ g: 128, a: 128 }), clear, red, bg],
};
describe("cube compositor", () => {
	it("orders by depth, blends premultiplied RGBA, and never mutates the input frames", () => {
		const output = compositeCube(inputs);
		expect([...output]).toEqual([127, 128, 0, 255]);
		expect([...bg.rgba]).toEqual([0, 0, 255, 255]);
		expect(faces.map((f) => f.depth)).toEqual([1, 2, 3, 4]);
	});
	it("keeps letterbox regions transparent and samples both orientations", () => {
		const two = {
			width: 1,
			height: 2,
			rgba: Uint8Array.of(255, 0, 0, 255, 0, 255, 0, 255),
		};
		const background = { width: 3, height: 2, rgba: new Uint8Array(24) };
		const row = { background, slots: [two, clear, clear, clear] };
		for (const flip of [false, true]) {
			const direct = panel({
				slot: 0,
				depth: 1,
				top: flip ? 1 : 0,
				bottom: flip ? 0 : 1,
			});
			const frame = compositeCube({
				...row,
				faces: [direct, ...faces.slice(1)],
			});
			expect(frame[3]).toBe(0);
			expect(frame[11]).toBe(0);
			expect(frame[4 + (flip ? 1 : 0)]).toBeGreaterThan(250);
			expect(frame[16 + (flip ? 0 : 1)]).toBeGreaterThan(250);
		}
	});
	it("rejects incomplete, duplicate and invalid frame descriptors before reading pixels", () => {
		expect(() => compositeCube({ ...inputs, slots: [] })).toThrow(/Four/);
		expect(() =>
			compositeCube({ ...inputs, faces: [faces[0], ...faces.slice(0, 3)] })
		).toThrow(/Four/);
		expect(() =>
			compositeCube({ ...inputs, background: { ...bg, width: 3 } })
		).toThrow(/RGBA/);
		expect(() =>
			compositeCube({
				...inputs,
				faces: [panel({ slot: 0, depth: 0 }), ...faces.slice(1)],
			})
		).toThrow(/projection/);
	});
});
