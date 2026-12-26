// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	hostTimestamp,
	seekSeconds,
	predictedSeekSeconds,
} from "../qcut-independent-effect/effect-clock.js";
import { createWarp } from "../qcut-independent-effect/warps.js";

describe("effect controller timestamps", () => {
	it.each([
		[0, 24, 0],
		[1, 24, 0.04166699999999998],
		[12, 24, 0.49999999999999994],
		[192, 24, 7.999999999999999],
		[3072, 24, 127.99999999999999],
		[10, 25, 0.39999999999999997],
		[3, 30, 0.09999999999999998],
		[6, 60, 0.09999999999999998],
		[1, 24000 / 1001, 0.041707999999999995],
		[12, 24000 / 1001, 0.5004999999999999],
	])("places frame %s at %s fps on the observed side of the boundary", (frame, fps, observed) => {
		const seconds = frame / fps;
		expect(seekSeconds({ seconds })).toBe(observed);
	});
	it("subtracts preroll only after predicting the next frame", () => {
		expect(hostTimestamp({ seconds: 0 })).toBe(0.2);
		expect(predictedSeekSeconds({ frame: 0, frameRate: 24 })).toBe(0);
		expect(predictedSeekSeconds({ frame: 1, frameRate: 24 })).toBe(0);
		expect(predictedSeekSeconds({ frame: 2, frameRate: 24 })).toBe(
			2 * 0.241667 - 0.2 - 0.2
		);
	});
	it.each([
		"light-shake",
		"tremble",
	] as const)("does not jump one frame early on %s", (kind) => {
		const width = 128;
		const input = new Uint8Array(width * width * 4);
		for (let i = 0; i < width * width; i++) {
			input[i * 4] = (i % width) * 2;
			input[i * 4 + 1] = Math.floor(i / width) * 2;
			input[i * 4 + 3] = 255;
		}
		const draw = createWarp({
			kind,
			width,
			height: width,
			value: 0.75,
			secondaryValue: 0.6,
		});
		const at = (64 * width + 64) * 4;
		function center({ seconds }: { seconds: number }) {
			const output = draw({
				input,
				output: new Uint8Array(input.length),
				seconds,
			});
			return Array.from(output.slice(at, at + 2));
		}
		expect(center({ seconds: 12 / 24 })).toEqual([128, 128]);
		expect(center({ seconds: 13 / 24 })).toEqual([130, 130]);
		expect(center({ seconds: 12 / (24000 / 1001) })).toEqual([130, 130]);
	});
});
