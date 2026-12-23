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
