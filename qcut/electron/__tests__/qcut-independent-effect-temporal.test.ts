// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	createTemporal,
	type TemporalKind,
} from "../qcut-independent-effect/temporal.js";
function timeline({
	kind,
	value,
	secondaryValue,
	fps = 24,
	length = 20,
}: {
	kind: TemporalKind;
	value?: number;
	secondaryValue?: number;
	fps?: number;
	length?: number;
}) {
	const draw = createTemporal({
		kind,
		width: 1,
		height: 1,
		value,
		secondaryValue,
	});
	return Array.from(
		{ length },
		(_, i) =>
			draw({ input: Uint8Array.of(i * 10, 0, 255, 255), seconds: i / fps })[0]
	);
}
describe("ordered temporal rendering", () => {
	it("holds the oldest haze frame, then starts a fresh cycle", () => {
		const draw = createTemporal({ kind: "haze", width: 1, height: 1 });
		const results = Array.from(
			{ length: 61 },
			(_, i) =>
				draw({
					input: Uint8Array.of(i === 0 ? 0 : 150, 0, 0, 255),
					seconds: i / 30,
				})[0]
		);
		expect(results[1]).toBe(5);
		expect(results[15]).toBe(75);
		expect(results[29]).toBe(145);
		expect(results[30]).toBe(150);
	});
	it("feeds the previous echo output back once per control interval", () => {
		expect(timeline({ kind: "echo" }).slice(0, 4)).toEqual([0, 1, 3, 6]);
		expect(timeline({ kind: "echo", value: 0.72 }).slice(0, 6)).toEqual([
			0, 10, 20, 21, 22, 23,
		]);
	});
	it("warms and rotates all four echo buffers", () => {
		const frames = timeline({ kind: "echo-ii" });
		expect(frames.slice(0, 4)).toEqual([0, 10, 20, 30]);
		expect(frames[4]).toBe(32);
		expect(frames[8]).toBe(66);
		expect(timeline({ kind: "echo-ii", value: 0 })).toEqual(
			Array.from({ length: 20 }, (_, i) => i * 10)
		);
	});
	it("replays from the first and third captured frames after a five-frame warmup", () => {
		expect(timeline({ kind: "stall" }).slice(0, 11)).toEqual([
			0, 10, 20, 30, 40, 50, 60, 20, 40, 20, 40,
		]);
		expect(
			timeline({ kind: "stall", value: 1, secondaryValue: 0 }).slice(-3)
		).toEqual([20, 20, 20]);
		expect(timeline({ kind: "stall", fps: 12 }).slice(-4)).toEqual([
			10, 30, 10, 30,
		]);
	});
	it("matches normalized feedback for every pair of byte values including ties", () => {
		const draw = createTemporal({ kind: "echo", width: 256, height: 256 });
		const a = new Uint8Array(256 * 256 * 4),
			b = a.slice(),
			expected = new Uint8ClampedArray(a.length);
		for (let i = 0; i < a.length; i++) {
			const pixel = i >>> 2;
			a[i] = pixel >>> 8;
			b[i] = pixel & 255;
			const previous = Math.fround(a[i] / 255);
			expected[i] =
				i % 4 === 3
					? b[i]
					: 255 *
						Math.fround(
							previous + Math.fround(0.1) * (Math.fround(b[i] / 255) - previous)
						);
		}
		draw({ input: a, seconds: 0 });
		const output = draw({ input: b, seconds: 1 / 25 });
		expect(Buffer.from(output).equals(new Uint8Array(expected.buffer))).toBe(
			true
		);
	});
	it("keeps RGBA lanes separate on unaligned views as the four input slots turn over", () => {
		const draw = createTemporal({ kind: "echo-ii", width: 257, height: 1 });
		const frames = Array.from({ length: 17 }, (_, j) =>
			Uint8Array.from(
				{ length: 257 * 4 + 1 },
				(_, i) => (17 * i * i + 39 * i * j + j * j * 31) % 256
			).subarray(1)
		);
		for (const [index, input] of frames.entries()) {
			const result = draw({ input, seconds: index / 30 });
			if (index !== 16) continue;
			const expected = new Uint8ClampedArray(input);
			for (let i = 0; i < input.length; i++) {
				if (i % 4 === 3) continue;
				expected[i] =
					(frames[11][i] +
						2 * frames[13][i] +
						4 * frames[15][i] +
						frames[9][i] +
						8 * input[i]) /
					16;
			}
			expect(Buffer.from(result).equals(new Uint8Array(expected.buffer))).toBe(
				true
			);
		}
	});
	const kinds: TemporalKind[] = ["echo", "echo-ii", "haze", "stall"];
	it.each(
		kinds
	)("owns input history and drops it on a rewind for %s", (kind) => {
		const draw = createTemporal({ kind, width: 1, height: 1 });
		const input = Uint8Array.of(0, 50, 100, 255);
		draw({ input, seconds: 0 });
		input.fill(255);
		const sample = draw({ input, seconds: 1 / 30 });
		if (kind === "echo" || kind === "haze") expect(sample[0]).toBeLessThan(30);
		expect(draw({ input, seconds: 0 })).toEqual(input);
		expect(() => draw({ input: input.slice(1), seconds: 0 })).toThrow(/RGBA/);
	});
});
