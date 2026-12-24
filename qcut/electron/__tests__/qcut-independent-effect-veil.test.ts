// @vitest-environment node
import { describe, expect, it } from "vitest";
import { compositionTime } from "../qcut-independent-effect/plate.js";
import {
	layerCycle,
	layerVideoClock,
} from "../qcut-independent-effect/layer-session.js";
import {
	bannerPose,
	focusFrame,
	inkSpacing,
	isVeil,
} from "../qcut-independent-effect/layer-veil.js";
import { LAYER_VEIL_PRESETS } from "../qcut-independent-effect/layer-veil-presets.js";
import { selectStrip } from "../qcut-independent-effect/seek-stream.js";
import { independentEffectLibrary } from "../qcut-independent-effect/profiles.js";

describe("animated mattes and viewfinder layers", () => {
	it("pins every local animation, program and video without enabling missing assets", () => {
		const { effects } = independentEffectLibrary();
		expect(LAYER_VEIL_PRESETS).toHaveLength(7);
		for (const preset of LAYER_VEIL_PRESETS) {
			const entry = effects.find(
				({ effectId }) => effectId === preset.effectId
			);
			expect(entry).toMatchObject({
				installed: false,
				supported: false,
				requiresAlgorithm: false,
				packageHash: preset.packageHash,
			});
			expect(isVeil(preset.kind)).toBe(true);
			for (const pin of [
				preset.fragment,
				...preset.stages,
				preset.animation,
				...preset.textures,
				...("clips" in preset ? preset.clips : []),
				...("streams" in preset
					? preset.streams.flatMap(({ strips }) => [...strips])
					: []),
			]) {
				expect(pin.sha256).toMatch(/^[0-9a-f]{64}$/);
				expect(pin.size).toBeGreaterThan(0);
			}
		}
		expect(isVeil("unregistered")).toBe(false);
	});
	it.each([
		[1080, 1920, 500, 888],
		[1440, 1920, 666, 888],
		[1080, 1080, 888, 888],
		[1920, 1440, 888, 666],
		[1920, 1080, 888, 500],
	])("picks the nearest focus strip for %i by %i", (width, height, w, h) => {
		const preset = LAYER_VEIL_PRESETS.find(
			({ kind }) => kind === "focus-finder"
		);
		if (preset?.kind !== "focus-finder") throw new Error("Missing viewfinder.");
		const strip = selectStrip({
			width,
			height,
			strips: preset.streams[0].strips,
			nearest: true,
		});
		expect(strip).toMatchObject({ width: w, height: h, frames: 97 });
	});
	it("ends the viewfinder overlay before the blur cycle and restarts it on seek", () => {
		expect(focusFrame({ time: 70 / 30 })).toEqual({ visible: true, index: 70 });
		expect(focusFrame({ time: 71 / 30 })).toEqual({
			visible: false,
			index: 71,
		});
		expect(focusFrame({ time: 2.99 }).visible).toBe(false);
		expect(focusFrame({ time: 0 })).toEqual({ visible: true, index: 0 });
	});
	it("keeps banner positions relative to the authored anchor", () => {
		const pose = { x: 0.5, y: 0.875, scale: 0.4, angle: 8 };
		expect(bannerPose({ pose })).toEqual(pose);
		expect(
			bannerPose({ pose, horizontal: 0, vertical: 1, size: 0 })
		).toMatchObject({ x: 0, y: 0.75, scale: 0 });
		expect(
			bannerPose({ pose, horizontal: 1, vertical: 0, size: 1 })
		).toMatchObject({ x: 1, y: 1, scale: 0.8 });
	});
	it.each([
		[1920, 1080, 1.08],
		[1080, 1920, 1.08],
		[3200, 1000, 1.6],
		[500, 1600, 0.8],
	])("keeps the ink radius isotropic on %i by %i", (width, height, pixels) => {
		const { x, y } = inkSpacing({ width, height });
		expect(x * width).toBeCloseTo(pixels, 9);
		expect(y * height).toBeCloseTo(pixels, 9);
	});
	it("uses the package end point for both the opacity and the light leak frame", () => {
		const preset = LAYER_VEIL_PRESETS.find((p) => p.kind === "amber-leak");
		if (!preset) throw new Error("Missing amber leak.");
		const cycle = layerCycle(preset);
		const clock = layerVideoClock({
			clip: preset.clips[0],
			timing: { duration: cycle },
			frameRate: 24,
		});
		expect(compositionTime({ elapsed: 108.5, cycle, speed: 1 })).toBeCloseTo(
			0.50036,
			10
		);
		expect(clock({ seconds: 108.5 }).index).toBe(13);
		expect(clock({ seconds: 0.5 }).index).toBe(11);
		expect(clock({ seconds: 72.5 }).index).toBe(13);
		expect(layerCycle({ kind: "color-quad" })).toBe(cycle);
		expect(layerCycle({ kind: "floating-frame" })).toBe(cycle);
		expect(layerCycle({ kind: "hover-panel" })).toBe(3);
		expect(layerCycle({ kind: "glass-window" })).toBe(3);
	});
	it("seeks both packed video layers across a 2.96 second loop without a second startup delay", () => {
		const preset = LAYER_VEIL_PRESETS.find(
			({ kind }) => kind === "autumn-matte"
		);
		if (preset?.kind !== "autumn-matte")
			throw new Error("Missing autumn matte.");
		expect(preset.clips).toHaveLength(2);
		for (const clip of preset.clips) {
			expect(clip.packed).toBe(true);
			const clock = layerVideoClock({
				clip,
				timing: { duration: 2.96, primeOnce: true },
				frameRate: 24,
			});
			expect(
				[1, 72, 0, 72, 1].map((frame) => clock({ seconds: frame / 24 }).index)
			).toEqual([0, 1, 0, 1, 0]);
		}
	});
});
