// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createChannel } from "../qcut-independent-effect/channel.js";
import { interpolatedAxis } from "../qcut-independent-effect/raster.js";

const width = 25,
	height = 21;
const input = Uint8Array.from(
	{ length: width * height * 4 },
	(_, i) => ((i % 7) * 18 + i * 23) % 255
);
const settings = { kind: "scan-glitch", width, height } as const;
function sample({ frame }: { frame: Uint8Array }) {
	return [0, 1, 2, 65, 128, 229, 705, 849, 1002].map((i) => frame[i]);
}
describe("scanline noise", () => {
	it("interpolates from the upper edge of each reversed 32-pixel block", () => {
		const rows = interpolatedAxis({ length: 108, other: 192, invert: true });
		const bits = new Uint32Array(rows.buffer);
		expect([0, 31, 32, 61, 78, 107].map((i) => bits[i])).toEqual([
			1065275543, 1060459861, 1060304516, 1054634438, 1049352722, 999797782,
		]);
		expect(rows).not.toEqual(
			interpolatedAxis({ length: 108, other: 192 }).reverse()
		);
	});
	it("moves only green when the fourth slider changes, even across the upper edge", () => {
		const draw = createChannel({
			...settings,
			values: [0.72, 0.23, 0.81, 0.34],
		});
		const drawNeutral = createChannel({
			...settings,
			values: [0.72, 0.23, 0.81, 0.5],
		});
		const args = { input, seconds: 0.1 };
		const out = draw(args),
			neutral = drawNeutral(args);
		expect(sample({ frame: out })).toEqual([
			0, 117, 82, 77, 157, 86, 69, 56, 114,
		]);
		expect(sample({ frame: neutral })).toEqual([
			0, 172, 82, 132, 157, 41, 24, 113, 114,
		]);
		expect(out.every((value, i) => i % 4 === 1 || value === neutral[i])).toBe(
			true
		);
		expect(out.every((value, i) => i % 4 !== 3 || value === input[i])).toBe(
			true
		);
	});
	it("replays the keyed burst after seeking across idle ticks", () => {
		const draw = createChannel(settings);
		const active = draw({ input, seconds: 0.2 });
		expect(sample({ frame: active })).toEqual([
			3, 41, 214, 37, 175, 29, 117, 135, 114,
		]);
		const idle = draw({ input, seconds: 0.3 });
		expect(idle).toEqual(input);
		expect(idle.buffer).not.toBe(input.buffer);
		expect(draw({ input, seconds: 0.2 })).toEqual(active);
	});
	it("zeros the scan and color displacement controls without affecting alpha", () => {
		const draw = createChannel({ ...settings, values: [0.5, 0, 0.5, 0.5] });
		expect(draw({ input, seconds: 0.1 })).toEqual(input);
	});
});
