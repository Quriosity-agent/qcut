// @vitest-environment node
import { describe, it, expect } from "vitest";
import { createPlateClock } from "../qcut-independent-effect/plate.js";
import { PLATE_PRESETS } from "../qcut-independent-effect/plate-presets.js";
import { selectPlateSource } from "../qcut-independent-effect/plate-variants.js";
import { createPlateSampler } from "../qcut-independent-effect/plate-sampler.js";
function find({ kind }: { kind: string }) {
	const profile = PLATE_PRESETS.find((x) => x.kind === kind);
	if (!profile) throw new Error("Missing preset " + kind);
	return profile;
}
describe("canvas-dependent video overlays", () => {
	it("uses authored aspect keys instead of codec dimensions", () => {
		const profile = find({ kind: "sniper-sight" });
		expect(selectPlateSource({ profile, width: 3, height: 4 }).filename).toBe(
			"mask2-2.mp4"
		);
		expect(selectPlateSource({ profile, width: 1, height: 1 }).filename).toBe(
			"mask1-2.mp4"
		);
		expect(
			selectPlateSource({ profile, width: 16, height: 9 }).textureWidth
		).toBe(1820);
		expect(
			selectPlateSource({ profile, width: 1, height: 2 }).textureWidth
		).toBe(1214);
	});
	it("maps portrait, wide and square crops to independently verified assets", () => {
		const profile = find({ kind: "local-scan" });
		for (const [width, height, filename] of [
			[1125, 2436, "5.8.mp4"],
			[1080, 1920, "9-16.mp4"],
			[1920, 1080, "16-9.mp4"],
			[235, 100, "2.35-1.mp4"],
			[512, 512, "1-1.mp4"],
		] as const) {
			const selected = selectPlateSource({ profile, width, height });
			expect(selected.filename).toBe(filename);
			expect(selected.sha256).toMatch(/^[a-f0-9]{64}$/);
		}
		const fixed = find({ kind: "fireworks" });
		expect(
			selectPlateSource({ profile: fixed, width: 1080, height: 1920 })
		).toBe(fixed);
	});
	it("separates layer cycle, key duration and texture duration during seeks", () => {
		const profile = find({ kind: "sliding-grid" });
		const at = createPlateClock({ profile, frameRate: 12 });
		expect(
			[7, 9, 19, 21, 35, 36, 37, 0].map((j) => at({ seconds: j / 12 }).index)
		).toEqual([17, 22, 47, 52, 86, 0, 3, 0]);
		for (const kind of ["local-scan", "magazine", "ribbons-sweep"]) {
			const entry = find({ kind });
			const sequential = createPlateClock({ profile: entry, value: 0.72 });
			const expected = Array.from({ length: 105 }, (_, j) =>
				sequential({ seconds: j / 8 })
			);
			const seek = createPlateClock({
				profile: entry,
				value: 0.72,
				frameRate: 8,
			});
			for (const j of [80, 55, 20, 4, 0, 43, 102, 77, 1, 25, 14, 13])
				expect(seek({ seconds: j / 8 })).toEqual(expected[j]);
		}
	});
	it("fades ribbons only in the authored tail", () => {
		const at = createPlateClock({
			profile: find({ kind: "ribbons-sweep" }),
			frameRate: 25,
		});
		expect(at({ seconds: 0 }).opacity).toBe(1);
		expect(at({ seconds: 2.8 }).opacity).toBeCloseTo(0.5, 2);
		expect(at({ seconds: 2.88 }).opacity).toBe(0);
		expect(at({ seconds: 3 }).opacity).toBe(1);
	});
	it("keeps the outside of reduced frame borders transparent", () => {
		const sample = createPlateSampler({
			width: 4,
			height: 4,
			textureWidth: 8,
			textureHeight: 4,
			packed: true,
			zoom: 0.5,
			layout: "frame",
		});
		const frame = sample({ yuv: new Uint8Array(48).fill(240) });
		expect(frame[3]).toBe(0);
		expect(frame[(1 * 4 + 1) * 4 + 3]).toBeGreaterThan(0);
		expect(frame.at(-1)).toBe(0);
	});
});
