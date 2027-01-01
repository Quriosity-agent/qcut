import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { TransitionCameraLayout } from "@qcut/editor-core";
import {
	bindCameraLayout,
	bindTimelineCamera,
	cameraLayoutForCut,
	readCameraLayout,
} from "../native-pipeline/transitions/camera-layout";
import { METAL_CATALOG } from "../native-pipeline/transitions/independent-catalog";
import {
	INDEPENDENT_TRANSITIONS,
	syncRendererMediaPresets,
} from "../native-pipeline/transitions/independent-presets";
import { jianyingTimelinePreviewCacheTestUtils } from "../jianying-transition/timeline-preview-cache";

vi.mock("electron", () => ({
	app: { getPath: () => "/tmp/qcut-camera-test" },
}));

function recordedPreset({ id }: { id: string }) {
	const preset = INDEPENDENT_TRANSITIONS.find((p) => p.id === id);
	if (!preset) throw new Error("Expected a camera preset");
	return {
		preset,
		identity: { presetId: preset.nativeId, packageHash: preset.packageHash },
	};
}

function draws({ count }: { count: number }) {
	return Array.from({ length: count }, (_, index) => index / count);
}

describe("recorded transition cameras", () => {
	const initialIds = INDEPENDENT_TRANSITIONS.map(({ nativeId }) => nativeId);
	beforeAll(() => {
		// Simulate a successful renderer capability check even on non-Metal CI.
		const projected = METAL_CATALOG.filter(
			({ id }) => id === "ring-pulse" || id === "stagger-pan"
		);
		syncRendererMediaPresets({
			nativeIds: [...initialIds, ...projected.map(({ nativeId }) => nativeId)],
		});
	});
	afterAll(() => syncRendererMediaPresets({ nativeIds: initialIds }));

	it.each([
		{
			id: "camera-screen-spin",
			settings: { layoutDraws: draws({ count: 96 }), tweenClock: "0:1,2:4" },
		},
		{
			id: "camera-flash-fall",
			settings: { layoutSeed: 0, tweenClock: "2:1,4:2" },
		},
		{ id: "camera-space-collage", settings: { layoutSeed: 0xffffffff } },
		{
			id: "camera-tile-rise",
			settings: { layoutDraws: draws({ count: 102 }) },
		},
		{ id: "ring-pulse", settings: { tweenClock: "1:1,6:7" } },
		{ id: "camera-tunnel", settings: { tweenClock: "1:1,199:3" } },
		{ id: "stagger-pan", settings: { tweenClock: "5:2" } },
	])("restores the exact CLI token for $id", ({ id, settings }) => {
		const { preset, identity } = recordedPreset({ id });
		const cameraLayout = readCameraLayout({
			...identity,
			cameraLayout: settings,
		});
		const saved = JSON.stringify({ ...identity, cameraLayout, id: "cut" });
		const restored = cameraLayoutForCut(JSON.parse(saved));
		expect(restored).toEqual(settings);
		expect(bindTimelineCamera({ preset, settings: restored })).toEqual(
			bindCameraLayout({ preset, ...settings })
		);
	});

	it("uses the cut seed when only the registration clock is supplied", () => {
		const { preset, identity } = recordedPreset({ id: "camera-screen-spin" });
		const cut = { ...identity, id: "scene-42" };
		const settings = cameraLayoutForCut({
			...cut,
			cameraLayout: { tweenClock: "2:1" },
		});
		expect(settings.layoutSeed).toEqual(cameraLayoutForCut(cut).layoutSeed);
		expect(bindTimelineCamera({ preset, settings })?.id).toEqual(
			"camera-screen-spin@t2:1@" + settings.layoutSeed
		);
	});

	it("rejects stale packages, unknown fields and unsupported backends", () => {
		const { identity } = recordedPreset({ id: "camera-screen-spin" });
		const cameraLayout = { layoutSeed: 13 };
		expect(() =>
			readCameraLayout({
				...identity,
				packageHash: "f".repeat(32),
				cameraLayout,
			})
		).toThrow();
		expect(() =>
			readCameraLayout({
				...identity,
				cameraLayout: { ...cameraLayout, ...{ presetId: "unknown" } },
			})
		).toThrow();
		expect(() =>
			readCameraLayout({
				...recordedPreset({ id: "page-turn" }).identity,
				cameraLayout,
			})
		).toThrow();
		expect(() =>
			bindTimelineCamera({ preset: undefined, settings: cameraLayout })
		).toThrow();
		expect(
			bindTimelineCamera({ preset: undefined, settings: {} })
		).toBeUndefined();
	});

	it.each([
		{},
		{ layoutSeed: -1 },
		{ layoutSeed: 2 ** 32 },
		{ layoutSeed: 1.5 },
		{ layoutDraws: [...draws({ count: 95 }), NaN] },
		{ layoutDraws: [...draws({ count: 95 }), 1] },
		{ layoutDraws: draws({ count: 95 }) },
		{ layoutDraws: draws({ count: 96 }), layoutSeed: 3 },
		{ tweenClock: "3:1" },
		{ tweenClock: "1:2,2:1" },
		{ tweenClock: "0:0" },
	])("rejects malformed camera input %#", (cameraLayout) => {
		const { identity } = recordedPreset({ id: "camera-screen-spin" });
		expect(() => readCameraLayout({ ...identity, cameraLayout })).toThrow();
	});

	it.each([
		["camera-screen-spin", 96],
		["camera-tile-rise", 102],
	] as const)("requires the complete %s tape in the CLI and editor", (id, count) => {
		const { preset, identity } = recordedPreset({ id });
		for (const n of [count - 1, count + 1]) {
			const cameraLayout = { layoutDraws: draws({ count: n }) };
			expect(() => readCameraLayout({ ...identity, cameraLayout })).toThrow(
				/draws/
			);
			expect(() => bindCameraLayout({ preset, ...cameraLayout })).toThrow(
				/draws/
			);
		}
	});

	// Counts from the host's shuffleCollage plus 36 depth draws.
	it.each([
		[0.25, 716],
		[0.5, 168],
		[0.75, 726],
	])("accounts for comparison order at %f", (value, count) => {
		const { preset, identity } = recordedPreset({ id: "camera-space-collage" });
		const layoutDraws = Array.from({ length: count }, () => value);
		expect(
			readCameraLayout({ ...identity, cameraLayout: { layoutDraws } })
		).toEqual({ layoutDraws });
		expect(bindCameraLayout({ preset, layoutDraws }).id).toMatch(
			/^camera-space-collage@d/
		);
		for (const tape of [
			layoutDraws.slice(0, 36),
			layoutDraws.slice(1),
			[...layoutDraws, value],
		]) {
			expect(() =>
				readCameraLayout({ ...identity, cameraLayout: { layoutDraws: tape } })
			).toThrow(/draw/);
		}
	});

	it("checks flash draws for each cut only after the actual window is known", () => {
		const { preset, identity } = recordedPreset({ id: "camera-flash-fall" });
		const settings = readCameraLayout({
			...identity,
			cameraLayout: { layoutDraws: draws({ count: 94 }) },
		});
		expect(bindTimelineCamera({ preset, settings })).toBeDefined();
		for (const frames of [48, 49, 60, 48]) {
			const bind = () => bindTimelineCamera({ preset, settings, frames });
			if (frames === 60) expect(bind).toThrow(/expected 118/);
			else expect(bind()).toBeDefined();
		}
		expect(bindTimelineCamera({ preset, settings: {}, frames: 60 })).toBe(
			preset
		);
		expect(
			bindTimelineCamera({ preset, settings: { layoutSeed: 0 }, frames: 60 })
				?.id
		).toBe("camera-flash-fall@0");
	});

	it.each([
		[48, "0:3", 80],
		[49, "1:1,3:75", 83],
		[48, "1:2", 85],
		[30, "2:2,3:350", 47],
		[1200, "4:60000", 2398],
	] as const)("respects the %i-frame callback clock %s", (frames, tweenClock, count) => {
		const { preset } = recordedPreset({ id: "camera-flash-fall" });
		const bind = ({ length }: { length: number }) =>
			bindCameraLayout({
				preset,
				frames,
				tweenClock,
				layoutDraws: draws({ count: length }),
			});
		expect(bind({ length: count }).id).toContain("@t" + tweenClock + "@d");
		expect(() => bind({ length: count - 1 })).toThrow(/draws/);
		expect(() => bind({ length: count + 1 })).toThrow(/draws/);
	});

	it("does not reuse a proxy if only the clock or one draw has changed", async () => {
		const { identity } = recordedPreset({ id: "camera-screen-spin" });
		const input = {
			inputPath: "/clip.mov",
			kind: "video" as const,
			sourceStart: 0,
			sourceDuration: 2,
			playbackRate: 1,
			reverse: false,
		};
		const file = {
			inputPath: input.inputPath,
			pathHash: "hash",
			size: 30,
			modifiedAt: 33,
		};
		const key = (
			settings: TransitionCameraLayout,
			profile = identity,
			fps = 24
		) =>
			jianyingTimelinePreviewCacheTestUtils.buildCacheKey({
				request: {
					...profile,
					inputA: input,
					inputB: input,
					width: 256,
					height: 144,
					duration: 2,
					fps,
					...settings,
				},
				inputAIdentity: file,
				inputBIdentity: file,
			});
		const layoutDraws = draws({ count: 96 });
		const replay = { layoutDraws, tweenClock: "1:1" };
		const [a, b, c, d] = await Promise.all([
			key(replay),
			key({ ...replay, layoutDraws: [...layoutDraws] }),
			key({ ...replay, tweenClock: "1:2" }),
			key({ ...replay, layoutDraws: [...layoutDraws.slice(0, -1), 0.25] }),
		]);
		expect(a).toBe(b);
		expect(new Set([a, c, d]).size).toBe(3);
		const flash = recordedPreset({ id: "camera-flash-fall" }).identity;
		const tape = { layoutDraws: draws({ count: 94 }) };
		await expect(key(tape, flash)).resolves.toBeTypeOf("string");
		await expect(key(tape, flash, 30)).rejects.toThrow(/expected 118/);
	});
});
