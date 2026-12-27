// @vitest-environment node
import {
	mkdirSync,
	mkdtempSync,
	rmSync,
	truncateSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { managedFeaturePath } from "../model-manager/paths.js";
import { INDEPENDENT_GRAPH_PROFILES } from "../qcut-independent-filter/graph-profiles.js";
import { decodeMaskHeader } from "../qcut-independent-filter/independent-skin-mask.js";
import { selectIndependentCatalog } from "../qcut-independent-filter/lut-catalog.js";
import { portraitModelAvailable } from "../qcut-independent-filter/scene-mask-source.js";

describe("scene mask availability and transport", () => {
	it("never accepts sky output for an upright person or skin request", () => {
		const header = Buffer.alloc(8);
		header.writeUInt32LE(320);
		header.writeUInt32LE(320, 4);
		expect(() => decodeMaskHeader({ header })).toThrow();
		expect(decodeMaskHeader({ header, sky: true })).toEqual({
			width: 320,
			height: 320,
		});
		header.writeUInt32LE(128);
		header.writeUInt32LE(224, 4);
		expect(() => decodeMaskHeader({ header, sky: true })).toThrow();
		expect(decodeMaskHeader({ header })).toEqual({ width: 128, height: 224 });
	});
	it("keeps elongated portrait mattes isolated from skin, sky and video responses", () => {
		const header = Buffer.alloc(8);
		for (const [width, height] of [
			[304, 128],
			[128, 512],
			[832, 128],
			[128, 3840],
			[128, 4096],
		]) {
			header.writeUInt32LE(width);
			header.writeUInt32LE(height, 4);
			expect(decodeMaskHeader({ header, portraitEffect: true })).toEqual({
				width,
				height,
			});
			expect(() => decodeMaskHeader({ header })).toThrow();
			expect(() => decodeMaskHeader({ header, sky: true })).toThrow();
			expect(() => decodeMaskHeader({ header, video: true })).toThrow();
		}
		for (const [width, height] of [
			[128, 4112],
			[128, 305],
			[288, 512],
			[128, 0],
			[256, 256],
			[127, 4096],
		]) {
			header.writeUInt32LE(width);
			header.writeUInt32LE(height, 4);
			expect(() =>
				decodeMaskHeader({ header, portraitEffect: true })
			).toThrow();
		}
	});
	it("accepts only bounded video shapes on the two-channel backend", () => {
		const header = Buffer.alloc(8);
		for (const [width, height] of [
			[288, 288],
			[512, 288],
			[288, 1536],
		]) {
			header.writeUInt32LE(width);
			header.writeUInt32LE(height, 4);
			expect(decodeMaskHeader({ header, video: true })).toEqual({
				width,
				height,
			});
			expect(() => decodeMaskHeader({ header })).toThrow();
		}
		for (const [width, height] of [
			[288, 513],
			[288, 1552],
			[272, 288],
			[128, 224],
			[320, 320],
		]) {
			header.writeUInt32LE(width);
			header.writeUInt32LE(height, 4);
			expect(() => decodeMaskHeader({ header, video: true })).toThrow();
		}
	});
	it("keeps photo and video pack discovery independent", () => {
		const cache = mkdtempSync(join(tmpdir(), "qcut-video-matte-"));
		try {
			const environment = {
				QCUT_MODEL_CACHE: cache,
				QCUT_INDEPENDENT_BEAUTY_PYTHON: process.execPath,
			};
			const root = managedFeaturePath({ feature: "effect-matte", environment });
			mkdirSync(root, { recursive: true });
			const file = join(root, "model.onnx");
			writeFileSync(file, "incomplete");
			expect(portraitModelAvailable({ environment, video: true })).toBe(false);
			truncateSync(file, 8355515);
			expect(portraitModelAvailable({ environment, video: true })).toBe(true);
			expect(portraitModelAvailable({ environment })).toBe(false);
		} finally {
			rmSync(cache, { recursive: true, force: true });
		}
	});
	it("selects both person effects only when the portrait worker is available", () => {
		const cards = INDEPENDENT_GRAPH_PROFILES.filter(
			({ kind }) => kind === "portrait-dual-lut" || kind === "polarizer"
		).map(({ resourceId, version, title }) => ({
			resourceId,
			version,
			title,
			categories: [],
			available: true,
			cacheStatus: "cached" as const,
			implementation: "shader" as const,
			verification: "unverified" as const,
			lutCount: 0,
			requirements: ["blit", "matting"],
		}));
		expect(cards).toHaveLength(2);
		for (const portraitReady of [false, true]) {
			const catalog = selectIndependentCatalog({
				catalog: { cards, count: cards.length },
				portraitReady,
			});
			const matching = catalog.cards.filter((c) =>
				cards.some(({ resourceId }) => resourceId === c.resourceId)
			);
			expect(matching).toHaveLength(portraitReady ? 2 : 0);
			for (const card of matching) expect(card.maskProvider).toBeUndefined();
		}
	});
	it("checks the managed path and executable without loading a graph during discovery", () => {
		const cache = mkdtempSync(join(tmpdir(), "qcut-scenes-"));
		try {
			const environment = {
				QCUT_MODEL_CACHE: cache,
				QCUT_INDEPENDENT_BEAUTY_PYTHON: process.execPath,
			};
			const root = managedFeaturePath({
				feature: "filter-scenes",
				environment,
			});
			mkdirSync(root, { recursive: true });
			const file = join(root, "portrait-v15.onnx");
			expect(portraitModelAvailable({ environment })).toBe(false);
			writeFileSync(file, "x");
			expect(portraitModelAvailable({ environment })).toBe(false);
			truncateSync(file, 830131);
			expect(portraitModelAvailable({ environment })).toBe(true);
			expect(
				portraitModelAvailable({
					environment: {
						...environment,
						QCUT_INDEPENDENT_BEAUTY_PYTHON: join(root, "missing"),
					},
				})
			).toBe(false);
		} finally {
			rmSync(cache, { recursive: true, force: true });
		}
	});
});
