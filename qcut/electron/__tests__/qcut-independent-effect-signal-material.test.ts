// @vitest-environment node
import { describe, it, expect } from "vitest";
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
	"Apple GPU signal pixels",
	() => {
		// Native samples at pixels that distinguish scanline, blur and noise-grid alignment.
		const rows = [
			{
				"kind": "ripple-rgb",
				"frame": 82,
				"checks": [
					[2850, 102],
					[2738, 68],
					[2726, 78],
					[1962, 38],
					[2734, 173],
				],
			},
			{
				"kind": "band-split",
				"frame": 43,
				"checks": [
					[3622, 226],
					[3610, 240],
					[3494, 59],
					[3614, 32],
					[3266, 214],
				],
			},
			{
				"kind": "neon-glitch",
				"frame": 17,
				"checks": [
					[929, 105],
					[801, 119],
					[797, 133],
					[925, 108],
					[794, 165],
				],
			},
			{
				"kind": "edge-glitch",
				"frame": 55,
				"checks": [
					[1838, 220],
					[1894, 233],
					[1850, 204],
					[1906, 217],
					[1826, 217],
				],
			},
			{
				"kind": "analog-70",
				"frame": 45,
				"checks": [
					[2250, 255],
					[3402, 255],
					[1674, 255],
					[2378, 42],
					[1482, 51],
				],
			},
		] as const;
		it.each(rows)("matches $kind after a backward seek", async ({
			kind,
			frame,
			checks,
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
				for (const [offset, value] of checks)
					expect(Math.abs(out[offset] - value)).toBeLessThanOrEqual(1);
				await session.draw({ ...args, seconds: 0 });
				expect(await session.draw(args)).toEqual(out);
			} finally {
				await session.close();
			}
		}, 30000);
	}
);
