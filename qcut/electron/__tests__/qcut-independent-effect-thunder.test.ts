import { describe, expect, it } from "vitest";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { lightingCascade } from "../qcut-independent-effect/lighting-cascade.js";
import { silhouetteBounds } from "../qcut-independent-effect/portrait-bounds.js";
import { matteOptions } from "../qcut-independent-effect/vision-capture.js";
import { PORTRAIT_THUNDER } from "../qcut-independent-effect/portrait-thunder-preset.js";
import {
	thunderClock,
	thunderFrames,
} from "../qcut-independent-effect/portrait-thunder.js";

const speed = PORTRAIT_THUNDER[0].secondaryDefault;
describe("thunder animation and footage", () => {
	it("uses the tracker rectangle at the right edge even when the soft outline spans half the frame", () => {
		expect(matteOptions({ profile: PORTRAIT_THUNDER[0] })).toEqual({
			backend: "portrait-region",
			short: 128,
		});
		const width = 128;
		const height = 224;
		const bytes = Buffer.alloc(width * height);
		bytes.fill(255, 120 * width + 65, 121 * width);
		const mask = { width, height, bytes, orientation: "top-left" as const };
		const soft = silhouetteBounds(mask);
		expect(soft?.x).toBe(soft?.width);
		const tracked = silhouetteBounds({
			...mask,
			subjectBounds: { left: 66, top: 121, right: 128, bottom: 224 },
		});
		expect(tracked).toMatchObject({ x: 65 / width, width: 63 / width });
	});
	it("opens the foreground window on the middle pulse and leaves half a second between cycles", () => {
		const clock = thunderClock({ speed });
		const at = (seconds: number) => clock({ seconds, duration: 7 });
		expect(at(1.25).gate).toBeCloseTo(0.5);
		expect(at(1.5).gate).toBeCloseTo(0);
		expect(at(2.25).gate).toBeCloseTo(0.5);
		expect(at(3.25).time).toBe(75);
		expect(at(3.5).time).toBe(75);
		expect(at(3.500001).time).toBeCloseTo(0);
		expect(at(59.5).time).toBe(75);
		expect(at(120).time).toBeCloseTo(25);
		expect(at(6.85).fade).toBeCloseTo(0.5);
		expect(() => at(-1)).toThrow(/time/);
	});
	it("keeps clip priming deterministic when seeking between cycles", () => {
		const clock = thunderClock({ speed });
		const sample = thunderFrames({ speed, frameRate: 2 });
		const index = (seconds: number) =>
			sample({
				seconds,
				subject: false,
				elapsed: clock({ seconds, duration: 28 }).elapsed,
			}).clips[0];
		expect(
			[0, 0.5, 1, 1.5, 2, 2.5, 3.5, 4, 4.5, 5, 5.5, 6, 11, 1].map(index)
		).toEqual([0, 24, 49, 74, 99, 109, 0, 25, 50, 75, 100, 109, 25, 49]);
		expect(
			thunderFrames({ speed, frameRate: 1 })({
				seconds: 4,
				elapsed: 0.5,
				subject: false,
			}).clips
		).toEqual([24]);
	});
	it("slows the sparks only when a subject is present and holds the last sequence frame", () => {
		const sample = thunderFrames({ speed, frameRate: 2 });
		expect(
			sample({ seconds: 1.5, elapsed: 1.5, subject: true }).streams
		).toEqual([26, 31]);
		expect(
			sample({ seconds: 1.5, elapsed: 1.5, subject: false }).streams
		).toEqual([31, 31]);
		expect(sample({ seconds: 3, elapsed: 3, subject: false }).streams).toEqual([
			44, 44,
		]);
	});
});
describe("eight octave glow", () => {
	const size = { width: 480, height: 640 };
	const shader = Buffer.from("void main(){}");
	const options = {
		...size,
		layer: 0,
		blur: shader,
		resolve: shader,
		intensity: 0.8,
	};
	it("preserves each vertical blur and switches to quarter resolution after three octaves", () => {
		const graph = layerGraph(size);
		expect(lightingCascade({ ...options, graph, threshold: shader })).toBe(18);
		expect(graph.passes[0]).toMatchObject({ width: 240, height: 320 });
		expect(graph.passes[7]).toMatchObject({ width: 120, height: 160 });
		expect(graph.passes[17].inputs).toMatchObject({
			u_GlowBlurTex8: 17,
			u_GlowBlurTex1: 3,
		});
	});
	it("uses short vertical steps for the unthresholded mask", () => {
		const graph = layerGraph(size);
		expect(lightingCascade({ ...options, graph })).toBe(16);
		expect(graph.passes[11].inputs.u_InputTex).toBe(11);
		expect(graph.passes[12].inputs.u_InputTex).toBe(11);
		expect(graph.passes[1].uniforms).toMatchObject({
			u_DownSample: 0.25,
			u_GLOWSAMPLE: 0,
		});
		expect(graph.passes[14].uniforms).toMatchObject({
			u_DownSample: 6.25,
			u_GLOWSAMPLE: 4,
		});
	});
});
