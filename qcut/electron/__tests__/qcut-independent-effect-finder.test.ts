// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	finderAssets,
	isFinder,
} from "../qcut-independent-effect/layer-finder.js";
import {
	layerCycle,
	layerVideoClock,
} from "../qcut-independent-effect/layer-session.js";
import { LAYER_FINDER_PRESETS } from "../qcut-independent-effect/layer-finder-presets.js";

describe("camera viewfinder overlays", () => {
	it("retains the short end guard after several composition loops", () => {
		const { kind, clips } = LAYER_FINDER_PRESETS[0];
		const duration = layerCycle({ kind });
		const frame = layerVideoClock({
			clip: { ...clips[2], keyDuration: 1.5 },
			timing: { duration },
			frameRate: 24,
		});
		expect(
			[0, 2, 74, 218, 290, 578, 74].map((i) => frame({ seconds: i / 24 }).index)
		).toEqual([0, 1, 2, 2, 3, 3, 2]);
	});
	it.each([
		[100, 100, "11"],
		[1080, 1920, "916"],
		[1920, 1080, "169"],
		[900, 1950, "58"],
		[2160, 1080, "21"],
		[480, 640, "34"],
		[640, 480, "43"],
		[1850, 1000, "1851"],
		[2350, 1000, "2351"],
	] as const)("pairs %i x %i with its movie and three stills", (width, height, key) => {
		const { index, stills } = finderAssets({ width, height });
		const { clips, textures } = LAYER_FINDER_PRESETS[0];
		expect(clips[index].file).toMatch("kuang" + key + ".mp4");
		expect(clips[index].packed).toBe(false);
		expect(stills.map((i) => textures[i].name)).toEqual(
			["touying", "zhezhao", "wenben"].map((name) => name + key + "_00000.png")
		);
	});
	it("rejects missing axes and unrecognized kinds", () => {
		expect(() => finderAssets({ width: 1, height: 0 })).toThrow();
		expect(isFinder("finder-push")).toBe(true);
		expect(isFinder("finder")).toBe(false);
	});
});
