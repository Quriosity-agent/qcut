// @vitest-environment node
import { describe, it, expect } from "vitest";
import { hasAcceleratedLumiRenderer } from "../qcut-independent-effect/lumi-host.js";
import {
	openSignalSession,
	signalClock,
	signalMaterial,
} from "../qcut-independent-effect/signal-material.js";
const base = { width: 32, height: 32 };
describe("signal material parameters", () => {
	it("preserves the edge shader clock and rounds other clips to microseconds", () => {
		const seconds = 1 / 30;
		expect(signalClock({ kind: "edge-glitch", seconds, speed: 1 })).toBe(
			0.033333
		);
		expect(signalClock({ kind: "analog-70", seconds, speed: 1 })).toBe(
			0.066666
		);
		expect(signalClock({ kind: "ripple-rgb", seconds, speed: 1 })).toBe(0.025);
		expect(() => signalClock({ kind: "neon-glitch", seconds: -1 })).toThrow(
			/Invalid/
		);
	});
	it("distinguishes implicit band intensity from the rounded UI value", () => {
		const settings = { ...base, kind: "band-split" } as const;
		expect(signalMaterial(settings)).toMatchObject({
			screenQuad: true,
			topDown: true,
			uniforms: { chroma: 1, amplitude: 0.09 },
		});
		expect(signalMaterial({ ...settings, values: [0, 0, 0.67] })).toMatchObject(
			{ uniforms: { chroma: expect.closeTo(1.02, 5), amplitude: 0 } }
		);
	});
	it("selects single and double half-size passes", () => {
		expect(signalMaterial({ ...base, kind: "neon-glitch" })).toMatchObject({
			singlePass: true,
			halfResolution: true,
		});
		expect(
			signalMaterial({
				...base,
				kind: "edge-glitch",
				width: 64,
				values: [1, 0.25, 1],
			})
		).toMatchObject({
			radius: 2,
			halfResolution: true,
			uniforms: { slope: [-1, 4] },
		});
	});
	it("rejects cancelled sessions before starting the renderer", async () => {
		const controller = new AbortController();
		controller.abort(new Error("cancelled"));
		await expect(
			openSignalSession({
				...base,
				signal: controller.signal,
				kind: "ripple-rgb",
			})
		).rejects.toThrow(/cancelled/);
	});
});
describe.skipIf(process.platform !== "darwin" || process.arch !== "arm64")(
	"macOS signal pixels",
	() => {
		// Both paths check shared native pixels. At noise-sensitive offsets, keep
		// the native GPU reference and the portable CPU regression vector separate.
		const rows = [
			{
				"kind": "ripple-rgb",
				"shared": [
					[1052, 13],
					[2129, 58],
					[2194, 102],
					[2373, 38],
					[22, 80],
				],
				"frame": 82,
				"checks": [
					[2850, 102, 36],
					[2738, 68, 9],
					[2726, 78, 24],
					[1962, 38, 90],
					[2734, 173, 222],
				],
			},
			{
				"kind": "band-split",
				"shared": [
					[3520, 225],
					[173, 212],
					[1602, 159],
					[993, 220],
					[3786, 156],
				],
				"frame": 43,
				"checks": [
					[3622, 226, 153],
					[3610, 240, 180],
					[3494, 59, 116],
					[3614, 32, 86],
					[3266, 214, 177],
				],
			},
			{
				"kind": "neon-glitch",
				"shared": [
					[628, 113],
					[3709, 100],
					[22, 157],
					[4009, 99],
					[78, 170],
				],
				"frame": 17,
				"checks": [
					[929, 105, 191],
					[801, 119, 204],
					[797, 133, 215],
					[925, 108, 190],
					[794, 165, 87],
				],
			},
			{
				"kind": "edge-glitch",
				"shared": [
					[1316, 15],
					[185, 192],
					[1250, 211],
					[241, 205],
					[1550, 208],
				],
				"frame": 55,
				"checks": [
					[1838, 220, 16],
					[1894, 233, 29],
					[1850, 204, 1],
					[1906, 217, 14],
					[1826, 217, 31],
				],
			},
			{
				"kind": "analog-70",
				"shared": [
					[2636, 248],
					[2181, 243],
					[3422, 248],
					[3669, 242],
					[1442, 240],
				],
				"frame": 45,
				"checks": [
					[2250, 255, 31],
					[3402, 255, 33],
					[1674, 255, 35],
					[2378, 42, 255],
					[1482, 51, 255],
				],
			},
		] as const;
		it.each(rows)("matches $kind after a backward seek", async ({
			kind,
			frame,
			checks,
			shared,
		}) => {
			const input = Uint8Array.from({ length: 32 * 32 * 4 }, (_, i) =>
				i % 4 === 3 ? 255 : ((i % 7) * 18 + i * 23) % 255
			);
			const session = await openSignalSession({
				...base,
				kind,
				values: [0.72, 0.23, 0.81],
				signal: new AbortController().signal,
			});
			const args = { input, seconds: frame / 24, duration: 4 };
			try {
				const out = await session.draw(args);
				const accelerated = await hasAcceleratedLumiRenderer();
				for (const [offset, value] of shared)
					expect(Math.abs(out[offset] - value)).toBeLessThanOrEqual(1);
				for (const [offset, gpu, cpu] of checks) {
					const value = accelerated ? gpu : cpu;
					expect(Math.abs(out[offset] - value)).toBeLessThanOrEqual(1);
				}
				await session.draw({ ...args, seconds: 0 });
				expect(await session.draw(args)).toEqual(out);
			} finally {
				await session.close();
			}
		}, 30000);
	}
);
