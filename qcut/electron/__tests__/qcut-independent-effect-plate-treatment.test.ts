// @vitest-environment node
import { describe, it, expect } from "vitest";
import { PLATE_PRESETS } from "../qcut-independent-effect/plate-presets.js";
import {
	createPlateBackdrop,
	wipeFlag,
} from "../qcut-independent-effect/plate-treatment.js";
import { plateTransform } from "../qcut-independent-effect/plate-layout.js";
import { createPlateClock } from "../qcut-independent-effect/plate.js";

function profileFor({ kind }: { kind: string }) {
	const profile = PLATE_PRESETS.find((p) => p.kind === kind);
	if (!profile) throw new Error("Missing " + kind);
	return profile;
}
describe("video overlays with a separate layer transform", () => {
	it("chooses the authored red flag crop by output ratio", () => {
		const profile = profileFor({ kind: "red-flag" });
		const options = {
			layout: profile.layout,
			placements: profile.placements,
			scale: 1,
			zoom: 1,
		};
		const landscape = plateTransform({ ...options, width: 1280, height: 720 });
		expect(landscape.step).toBe(1);
		expect(landscape.shiftY).toBeCloseTo(-29);
		expect(landscape.edge).toBe("transparent");
		const vertical = plateTransform({ ...options, width: 540, height: 960 });
		expect(vertical.step).toBeCloseTo(1 / 0.37);
		expect(vertical.shiftX).toBeCloseTo(-52);
	});
	it("keeps the wipe mask premultiplied and the frame guard bytes intact", () => {
		const buf = new Uint8Array(4 * 20 * 20 + 8).fill(255);
		const frame = buf.subarray(4, -4);
		wipeFlag({ frame, width: 20, height: 20 });
		expect(frame[0]).toBe(255);
		expect(frame.at(-1)).toBe(0);
		expect(frame.some((x) => x > 0 && x < 255)).toBe(true);
		expect(frame.every((x, i) => x === frame[i - (i % 4)])).toBe(true);
		expect(buf.at(-1)).toBe(255);
	});
	it("uses the 40 ms source lead before remapping; random requests do not change the answer", () => {
		const profile = profileFor({ kind: "holiday-flag" });
		const clock = createPlateClock({ profile, frameRate: 12 });
		expect(clock({ seconds: 0 }).index).toBe(0);
		expect(clock({ seconds: 1 / 12 }).index).toBe(2);
		expect(clock({ seconds: 3 }).index).toBe(2);
		expect(clock({ seconds: 0 }).index).toBe(0);
	});
	it("brightens the footage behind the curtain and resets on the next frame", () => {
		const paint = createPlateBackdrop({
			width: 1,
			height: 1,
			speed: 1,
			kind: "lucky-draw",
		});
		const input = Uint8Array.of(0, 100, 255, 67);
		expect([...paint({ input, seconds: 1.1 })]).toEqual([51, 131, 255, 67]);
		expect([...paint({ input, seconds: 34 / 30 })]).toEqual([0, 100, 255, 67]);
		expect([...input]).toEqual([0, 100, 255, 67]);
	});
	it("uses a symmetric rounded backdrop without darkening alpha", () => {
		const width = 11,
			height = 19;
		const shade = createPlateBackdrop({
			width,
			height,
			kind: "bat-flight",
			speed: 1,
		});
		const input = new Uint8Array(width * height * 4).fill(255);
		const output = shade({ input, seconds: 0 });
		expect(output[0]).toBeLessThan(100);
		expect(output[0]).toBe(output.at(-4));
		expect(output[(width * height - 1) * 2]).toBe(255);
		expect(output[3]).toBe(255);
		expect(input[0]).toBe(255);
	});
});
