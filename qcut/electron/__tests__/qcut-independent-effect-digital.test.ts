// @vitest-environment node
import { describe, expect, it } from "vitest";
import { retainedHistoryFrames } from "../qcut-independent-effect/editor-history.js";
import { focusClock } from "../qcut-independent-effect/focus-dv-clock.js";
import { focusLabels } from "../qcut-independent-effect/focus-dv-labels.js";
import { independentEffectProfile } from "../qcut-independent-effect/profiles.js";
import { dcrControls, dcrGraph } from "../qcut-independent-effect/seek-dcr.js";
import { digitalClock } from "../qcut-independent-effect/seek-digital.js";
import { SEEK_DIGITAL_PRESETS } from "../qcut-independent-effect/seek-digital-presets.js";
import { focusDvGraph } from "../qcut-independent-effect/seek-focus-dv.js";

const size = { width: 1080, height: 1920 };
const shaders = Array.from({ length: 16 }, () => Buffer.from("void main(){}"));
const camera = { ...size, shaders, values: [] };
const sample =
	'local AE = {["ADBE Gaussian Blur 2-0001"]={k={{0,2},{1,6}},s={{o={{0,2}},i={{1,6}}}}},["ADBE Motion Blur-0002"]={k={{0,6},{1,2}},s={{o={{0,6}},i={{1,2}}}}}}';
const animation = Buffer.from(sample);

describe("digital camcorders", () => {
	it("retains one frame for both digital cameras", () => {
		expect(SEEK_DIGITAL_PRESETS).toHaveLength(2);
		for (const preset of SEEK_DIGITAL_PRESETS) {
			const profile = independentEffectProfile(preset);
			expect(profile?.kind).toBe(preset.kind);
			expect(retainedHistoryFrames({ profile })).toBe(1);
		}
	});
	it("caps the DCR sensor before scaling and preserves explicit zero settings", () => {
		expect(dcrControls(camera)).toMatchObject({
			target: { width: 374, height: 665 },
			shift: 1,
			edge: 1.5,
			alpha: 0,
			sharpness: 3.9,
			line: 0.1,
			sticker: 1,
		});
		expect(dcrControls({ ...size, values: [0, 0, 0, 0] })).toMatchObject({
			target: { width: 748, height: 1331 },
			shift: 0.5,
			edge: 0,
			alpha: 0,
			sharpness: 0,
			line: 0,
			sticker: 0,
		});
		expect(
			dcrControls({ width: 1, height: 1, values: [1, 1, 1] })
		).toMatchObject({
			target: { width: 1, height: 1 },
			direction: [-2, 0],
			sharpness: 13,
		});
	});
	it("uses current, empty and previous scan fields in the DCR startup interval", () => {
		const clock = digitalClock({ frameRate: 4 });
		expect(clock({ seconds: 0, historyChange: 0 })).toEqual([1, 0]);
		expect(clock({ seconds: 0.25, historyChange: 2 })).toEqual([0, 1]);
		expect(clock({ seconds: 0.25, historyChange: 1 })).toEqual([0, 1]);
		expect(clock({ seconds: 0.5, historyChange: 2 })).toEqual([0, 0]);
		expect(clock({ seconds: 0.75, historyChange: 0 })).toEqual([1, 0]);
		const fast = digitalClock({ frameRate: 30 });
		expect(fast({ seconds: 0.1, historyChange: 2 })[0]).toBe(1);
		expect(fast({ seconds: 0.100001, historyChange: 2 })[0]).toBe(0);
	});
	it("keeps the edge camera in portrait and the original frame under the overlay", () => {
		const { passes } = dcrGraph({ ...camera, width: 1920, height: 1080 });
		expect(passes[0].history).toEqual({
			inputImageTextureLast: { cache: 0, age: 1 },
		});
		expect(passes[5].inputs).toEqual({
			firstBlurTexture: 4,
			inputImageTexture: 5,
		});
		expect(passes[12]).toMatchObject({
			width: 429,
			height: 762,
			inputs: { inputImageTexture: 12 },
		});
		expect(passes.slice(13, 17).map((p) => p.uniforms.blurRange)).toEqual([
			2, 2, 1, 1,
		]);
		expect(passes[18].inputs).toMatchObject({
			LeftDownTexture: -4,
			inputImageTexture1: 0,
		});
		expect(passes[19].inputs).toEqual({ original: 0, rendered: 19 });
	});
	it("interpolates focus and motion independently and wraps the 30 Hz counter", () => {
		const focusTime = focusClock({ animation, intensity: 0.5 });
		const clock = digitalClock({ frameRate: 24, focusTime });
		expect(clock({ seconds: 0, historyChange: 0 })).toEqual([1, 1, 4, 0]);
		const [initial, x, y, count] = clock({ seconds: 0.5, historyChange: 2 });
		expect(initial).toBe(0);
		expect(x).toBeCloseTo(2, 4);
		expect(y).toBeCloseTo(4, 4);
		// Removing 200 ms of preroll puts the exact half-second just below tick 15.
		expect(count).toBe(14);
		expect(focusTime({ seconds: 0.500001 })[2]).toBe(15);
		expect(focusTime({ seconds: 600 })).toEqual([3, 4, 0]);
		expect(focusClock({ animation })({ seconds: 1 })).toEqual([0, 0, 30]);
	});
	it("rejects missing or malformed focus tracks without executing input", () => {
		expect(() => focusClock({})).toThrow(/Missing/);
		for (const text of [
			sample.replace("1,6", "0,6"),
			sample.replace("o={{0,2}}", "o={{2,2}}"),
			sample.replace("1,6", "f(),6"),
		]) {
			expect(() => focusClock({ animation: Buffer.from(text) })).toThrow(
				/Invalid/
			);
		}
	});
	it("rotates the viewfinder on portrait inputs only and clamps beyond known aspects", () => {
		expect(focusLabels({ width: 750, height: 1000 })).toEqual({
			rotated: 1,
			unit: 0.78,
			anchors: [658 / 750, 0.119, 665 / 750, 0.876],
		});
		expect(focusLabels({ width: 1000, height: 1000 })).toMatchObject({
			rotated: 0,
			unit: 0.98,
		});
		expect(focusLabels({ width: 4000, height: 1000 })).toMatchObject({
			rotated: 0,
			unit: 1.28,
		});
	});
	it("retains the cropped, chromatically shifted focus image before blending", () => {
		const {
			graph: { passes },
			source,
		} = focusDvGraph(camera);
		expect(passes[1]).toMatchObject({ width: 1350, height: 2400 });
		expect(passes[2].uniforms.u_step_x).toBeCloseTo(1 / 720);
		expect(passes[9].uniforms.u_step_y).toBeCloseTo(1 / 10240);
		expect(passes[11].inputs).toMatchObject({ digits: -4, rightIcon: -3 });
		expect(passes[source - 1].uniforms.gx).toBe(2);
		expect(passes[source].inputs).toEqual({ nowImageTexture: source });
		expect(passes[source].history).toEqual({
			lastImageTexture: { cache: 0, age: 1 },
		});
		const minimal = focusDvGraph({ ...camera, values: [0, 0, 0, 0, 0, 0] });
		expect(minimal.source).toBe(source - 1);
		expect(minimal.graph.passes[minimal.source - 1].uniforms.gx).toBe(0);
	});
	it("rejects incomplete camera materials before opening a worker", () => {
		const partial = { ...camera, shaders: shaders.slice(1) };
		expect(() => dcrGraph(partial)).toThrow(/Incomplete/);
		expect(() => focusDvGraph(partial)).toThrow(/Incomplete/);
	});
});
