// @vitest-environment node
import { describe, it, expect } from "vitest";
import { createFocus } from "../qcut-independent-effect/focus.js";
import { createProjector } from "../qcut-independent-effect/projector.js";

const width = 96,
	height = 72;
const input = Uint8Array.from({ length: width * height * 4 }, (_, i) =>
	i % 4 === 3 ? i % 255 : (Math.floor(i / 4) % 17) * 15
);
function snapshot({ out }: { out: Uint8Array }) {
	expect(out.every((v, i) => i % 4 !== 3 || input[i] === v)).toBe(true);
	return [0, 1, 2, 81, 1500, 4310, 6911].map((i) => out[i * 4]);
}
describe("focus and projector effects", () => {
	it("resolves the asymmetric highlight footprint at integer aperture boundaries", () => {
		const draw = createFocus({ kind: "focus-in", width, height });
		expect(snapshot({ out: draw({ input, seconds: 0 }) })).toEqual([
			71, 79, 89, 188, 108, 151, 151,
		]);
		expect(snapshot({ out: draw({ input, seconds: 0.5 }) })).toEqual([
			54, 65, 75, 190, 97, 147, 147,
		]);
		expect(draw({ input, seconds: 3 })).toEqual(input);
	});
	it("never brightens an image with zero aperture", () => {
		const draw = createFocus({
			kind: "focus-in",
			width,
			height,
			secondaryValue: 0,
		});
		expect(draw({ input, seconds: 0 })).toEqual(input);
	});
	it("isolates the unchanged center tap before a heartbeat pulse", () => {
		const draw = createFocus({ kind: "heartbeat", width, height });
		expect(draw({ input, seconds: 0 })).toEqual(input);
		expect(snapshot({ out: draw({ input, seconds: 0.5 }) })).toEqual([
			67, 63, 65, 161, 128, 147, 154,
		]);
		expect(snapshot({ out: draw({ input, seconds: 1 }) })).toEqual([
			0, 15, 30, 197, 61, 136, 136,
		]);
	});
	it("handles the center of odd frames without dividing by zero", () => {
		const draw = createFocus({ kind: "heartbeat", width: 1, height: 1 });
		const out = draw({ input: Uint8Array.of(32, 0, 255, 27), seconds: 0.6 });
		expect(out[0]).toBeGreaterThan(32);
		expect([...out.slice(1)]).toEqual([0, 255, 27]);
	});
	it("samples the projected frame with microsecond precision", () => {
		const draw = createProjector({ width, height });
		expect(snapshot({ out: draw({ input, seconds: 0 }) })).toEqual([
			35, 50, 65, 176, 95, 116, 135,
		]);
		expect(snapshot({ out: draw({ input, seconds: 5 / 24 }) })).toEqual([
			0, 15, 30, 195, 63, 138, 138,
		]);
		expect(draw({ input, seconds: 5 / 24 })).toEqual(
			draw({ input, seconds: 0.208333 })
		);
	});
	it("passes through a zero projector range without aliasing the source", () => {
		const draw = createProjector({ width, height, value: 0 });
		const output = draw({ input, seconds: 0.62 });
		expect(output).toEqual(input);
		expect(output.buffer).not.toBe(input.buffer);
	});
});
