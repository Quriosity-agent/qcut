// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	snowExposure,
	televisionFrame,
	televisionZoom,
} from "../qcut-independent-effect/plate-keyframes.js";
import { PLATE_PRESETS } from "../qcut-independent-effect/plate-presets.js";
import { selectPlateSource } from "../qcut-independent-effect/plate-variants.js";
import { openPlatePair } from "../qcut-independent-effect/plate-pair.js";

describe("keyframed video overlays", () => {
	it.each([
		{ width: 96, height: 96, fps: 25 },
		{ width: 96, height: 128, fps: 24 },
		{ width: 60, height: 130, fps: 24 },
		{ width: 128, height: 72, fps: 25 },
		{ width: 128, height: 96, fps: 25 },
	])("pairs the $width × $height bezel and mask clocks", ({
		width,
		height,
		fps,
	}) => {
		const profile = PLATE_PRESETS.find((item) => item.kind === "retro-tv");
		if (!profile) throw new Error("missing retro-tv");
		const source = selectPlateSource({ profile, width, height });
		expect(source.fps).toBe(fps);
		expect(source.frames).toBe(3 * fps);
		expect(source.behind).toMatchObject({
			fps,
			frames: 3 * fps,
			textureWidth: source.textureWidth,
			textureHeight: source.textureHeight,
			filename: source.filename.replace(".mp4", "MASK2.mp4"),
		});
	});
	it("uses both zoom segments and clamps endpoints", () => {
		expect(televisionZoom({ time: 0.25 })).toBe(1);
		expect(televisionZoom({ time: 1.916667 })).toBeCloseTo(1.594705, 5);
		expect(televisionZoom({ time: 2.5 })).toBeCloseTo(4.9053, 3);
		expect(televisionZoom({ time: 3 })).toBe(5.84);
	});
	it("uses independent layers and preserves coverage at partially transparent edges", async () => {
		const input = Uint8Array.of(10, 20, 30, 16, 40, 50, 60, 0);
		const behind = Uint8Array.of(128, 255, 0, 0, 0, 255, 255, 255);
		const front = Uint8Array.of(210, 0, 70, 255, 100, 100, 100, 255);
		const layer =
			({ pixels }: { pixels: Uint8Array }) =>
			() => ({
				completion: Promise.resolve(),
				draw: async ({ input: original }: { input: Uint8Array }) => {
					expect(original).toBe(input);
					return pixels;
				},
			});
		const pair = openPlatePair({
			active: new AbortController().signal,
			openFront: layer({ pixels: front }),
			openBehind: layer({ pixels: behind }),
			combine: ({ seconds, ...images }) =>
				televisionFrame({ ...images, time: seconds, width: 2, height: 1 }),
		});
		const output = await pair.draw({ input, seconds: 0 });
		expect(output).toEqual(Uint8Array.of(110, 10, 50, 16, 40, 50, 60, 0));
		expect(input[0]).toBe(10);
		await pair.completion;
	});
	it("cancels both decoders when compositing fails", async () => {
		const signals: AbortSignal[] = [];
		const open = ({ active }: { active: AbortSignal }) => {
			signals.push(active);
			return {
				completion: Promise.resolve(),
				draw: async () => new Uint8Array(4),
			};
		};
		const pair = openPlatePair({
			active: new AbortController().signal,
			openBehind: open,
			openFront: open,
			combine: () => {
				throw new Error("invalid mask");
			},
		});
		await expect(
			pair.draw({ input: new Uint8Array(4), seconds: 0 })
		).rejects.toThrow("invalid mask");
		expect(signals.map((signal) => signal.aborted)).toEqual([true, true]);
	});
	it("applies the grayscale ramp before snow without scaling the snow itself", () => {
		const input = Uint8Array.of(255, 0, 0, 42);
		expect(snowExposure({ input, time: 0.79 })).toEqual(input);
		expect(snowExposure({ input, time: 2.5, intensity: 0 })).toEqual(input);
		expect(snowExposure({ input, time: 2.25 })).toEqual(
			Uint8Array.of(82, 82, 82, 42)
		);
		expect(snowExposure({ input, time: 2.25, intensity: 0.25 })).toEqual(
			Uint8Array.of(168, 41, 41, 42)
		);
		expect(input[0]).toBe(255);
	});
});
