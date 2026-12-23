// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createChannel } from "../qcut-independent-effect/channel.js";

const width = 25;
const height = 21;
const input = Uint8Array.from(
	{ length: width * height * 4 },
	(_, i) => ((i % 7) * 18 + i * 23) % 255
);
const samples = [0, 1, 2, 65, 127, 229, 705, 849, 1002];
function pixels({ frame }: { frame: Uint8Array }) {
	return samples.map((index) => frame[index]);
}

describe("channel effects", () => {
	it("retains the green channel and shifts red and blue independently of the zoom", () => {
		const settings = { kind: "rgb-jolt", width, height } as const;
		const draw = createChannel(settings);
		const adjusted = createChannel({
			...settings,
			values: [undefined, undefined, 0.1],
		});
		const frame = { input, seconds: 0.12 };
		const original = draw(frame);
		const shifted = adjusted(frame);
		expect(pixels({ frame: original })).toEqual([
			183, 70, 136, 67, 190, 86, 94, 167, 41,
		]);
		expect(pixels({ frame: shifted })).toEqual([
			196, 70, 132, 67, 190, 86, 94, 167, 80,
		]);
		expect(
			shifted.every((value, i) => i % 2 === 0 || value === original[i])
		).toBe(true);
		const bypass = draw({ input, seconds: 0 });
		expect(bypass).toEqual(input);
		expect(bypass.buffer).not.toBe(input.buffer);
	});
	it("advances the wave on render ticks, including the first frame after a seek", () => {
		const settings = { kind: "screen-wave", width, height } as const;
		const slow = createChannel({ ...settings, frameRate: 12 });
		const fast = createChannel({ ...settings, frameRate: 30 });
		const atTen = slow({ input, seconds: 10 / 12 });
		expect(pixels({ frame: atTen })).toEqual([
			24, 65, 106, 25, 99, 21, 161, 165, 114,
		]);
		expect(fast({ input, seconds: 10 / 30 })).toEqual(atTen);
		expect(slow({ input, seconds: 0 })).not.toEqual(atTen);
		expect(slow({ input, seconds: 10 / 12 })).toEqual(atTen);
		const adjusted = createChannel({ ...settings, values: [0.6, 0.6, 0.3333] });
		expect(pixels({ frame: adjusted({ input, seconds: 10 / 24 }) })).toEqual([
			0, 41, 82, 139, 111, 48, 120, 125, 67,
		]);
	});
	it("replays monochromatic grain by timestamp and respects zero intensity", () => {
		const settings = { kind: "grain", width, height } as const;
		const draw = createChannel(settings);
		const first = draw({ input, seconds: 0 });
		expect(pixels({ frame: first })).toEqual([
			24, 65, 106, 4, 134, 0, 255, 143, 70,
		]);
		expect(draw({ input, seconds: 0.721 })).not.toEqual(first);
		expect(draw({ input, seconds: 10 })).toEqual(first);
		expect(
			createChannel({ ...settings, values: [0] })({ input, seconds: 1 })
		).toEqual(input);
		expect(first.every((value, i) => i % 4 !== 3 || value === input[i])).toBe(
			true
		);
	});
	it("applies radial blur before the chromatic offsets and retains source alpha", () => {
		const settings = { kind: "radial-fringe", width, height } as const;
		const draw = createChannel({ ...settings, values: [0.72, 0.23] });
		const out = draw({ input, seconds: 0 });
		expect(pixels({ frame: out })).toEqual([
			69, 71, 124, 43, 134, 72, 143, 183, 153,
		]);
		expect(out.every((value, i) => i % 4 !== 3 || value === input[i])).toBe(
			true
		);
		expect(
			createChannel({ ...settings, values: [0, 0.5] })({ input, seconds: 0 })
		).toEqual(input);
	});
	it("rejects invalid dimensions, clocks, timestamps, and frame lengths", () => {
		const settings = { kind: "rgb-jolt", width, height } as const;
		expect(() => createChannel({ ...settings, width: 0 })).toThrow(RangeError);
		expect(() => createChannel({ ...settings, frameRate: NaN })).toThrow(
			RangeError
		);
		const draw = createChannel(settings);
		expect(() => draw({ input, seconds: -1 })).toThrow(RangeError);
		expect(() => draw({ input: input.subarray(4), seconds: 0 })).toThrow(
			RangeError
		);
	});
});
