// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	bassMeter,
	bassTimeline,
} from "../qcut-independent-effect/bass-spectrum.js";
import { SCENE_BASS_PRESETS } from "../qcut-independent-effect/scene-bass-presets.js";
import { bassGraph } from "../qcut-independent-effect/scene-bass.js";
import {
	BASS_COUNT,
	spectrumBands,
	spectrumEnd,
} from "../qcut-independent-effect/player-spectrum.js";

function linear() {
	return [
		{ key: "effects_adjust_filter", value: 0.3 },
		{ key: "effects_adjust_color", value: 0 },
	];
}
describe("bass glitch", () => {
	it("advertises the native untouched curve while preserving an explicit linear zero", () => {
		const [preset] = SCENE_BASS_PRESETS;
		const color = preset.extraControls.find(
			({ key }) => key === "effects_adjust_color"
		);
		expect(color?.defaultValue).toBe(0.5);
		const bins = new Float32Array(BASS_COUNT).fill(1);
		const fallback = bassMeter({})({ bins })[0];
		const partial = bassMeter({
			adjustValues: [{ key: preset.slider, value: preset.defaultValue }],
		})({ bins })[0];
		const advertised = bassMeter({
			adjustValues: preset.extraControls.map(({ key, defaultValue }) => ({
				key,
				value: defaultValue,
			})),
		})({ bins })[0];
		const raw = bassMeter({ adjustValues: linear() })({ bins })[0];
		expect(fallback).toBe(advertised);
		expect(partial).toBe(advertised);
		expect(raw).toBeGreaterThan(0);
		expect(fallback).toBeCloseTo(1 - (1 - raw) ** 4, 6);
		expect(fallback).toBeGreaterThan(raw);
	});
	it("ramps from a saturated first frame into the decaying peak ratio", () => {
		const meter = bassMeter({ adjustValues: linear() });
		const bins = new Float32Array(BASS_COUNT).fill(64);
		const levels: number[] = [];
		for (let frame = 1; frame <= 5; frame++) {
			const ratio = 0.5 / 0.99 ** frame;
			levels.push(1 + ((ratio - 1) * frame) / 5);
			const recent = levels.slice(-3);
			const expected =
				recent.reduce((sum, value) => sum + value, 0) / recent.length;
			expect(meter({ bins })[0]).toBeCloseTo(expected, 6);
		}
	});
	it("interrupts long seeks and resumes the exact sequential meter history", async () => {
		const samples = new Float32Array(160000);
		for (let i = 100; i < samples.length; i += 599) samples[i] = 0.5;
		const options = { samples, fps: 30 };
		const timeline = bassTimeline(options);
		const position = {
			frame: 80,
			first: 0,
			layerIndex: 1,
			adjustValues: linear(),
		};
		const controller = new AbortController();
		const job = timeline.readAsync({ ...position, signal: controller.signal });
		controller.abort(new Error("seek cancelled"));
		await expect(job).rejects.toThrow("seek cancelled");
		const expected = bassTimeline(options)(position);
		expect(await timeline.readAsync(position)).toEqual(expected);
		expect(timeline(position)).toEqual(expected);
		await expect(
			timeline.readAsync({ ...position, signal: controller.signal })
		).rejects.toThrow("seek cancelled");
	});
	it("retains the five-frame warmup, three-frame average and decaying peak", () => {
		const meter = bassMeter({ adjustValues: linear() });
		const quiet = new Float32Array(BASS_COUNT);
		const loud = new Float32Array(BASS_COUNT).fill(0.05);
		for (let i = 0; i < 5; i++) expect(meter({ bins: quiet })[0]).toBe(0);
		expect(meter({ bins: loud })[0]).toBeCloseTo(1 / 3);
		expect(meter({ bins: loud })[0]).toBeCloseTo(2 / 3);
		expect(meter({ bins: quiet })[0]).toBeCloseTo(2 / 3);
		expect(meter({ bins: quiet })[0]).toBeCloseTo(1 / 3);
		expect(meter({ bins: quiet })[0]).toBe(0);
		expect(
			meter({ bins: new Float32Array(BASS_COUNT).fill(0.025) })[0]
		).toBeCloseTo(0.5 / 0.99 ** 5 / 3, 6);
	});
	it("rejects malformed bass inputs before they can poison subsequent frames", () => {
		const meter = bassMeter({});
		expect(() => meter({ bins: new Float32Array(1) })).toThrow(/spectrum/);
		expect(() =>
			meter({ bins: new Float32Array(BASS_COUNT).fill(Number.NaN) })
		).toThrow(/energy/);
	});
	it("rebuilds the same progress after a seek and isolates overlapping layers", () => {
		const samples = new Float32Array(48000);
		samples[12000] = 1;
		samples[18000] = 0.3;
		const fps = 24;
		const first = 3;
		const timeline = bassTimeline({ samples, fps });
		const adjustValues = linear();
		const meter = bassMeter({ adjustValues });
		const expected = Array.from({ length: 12 }, (_, frame) => {
			const end = spectrumEnd({ seconds: (frame + first) / fps });
			return meter({ bins: spectrumBands({ samples, end, bass: true }) });
		});
		for (const frame of [8, 6, 0, 10, 7, 11])
			expect(timeline({ frame, first, layerIndex: 0, adjustValues })).toEqual(
				expected[frame]
			);
		expect(
			timeline({ frame: 0, first: 8, layerIndex: 1, adjustValues })[0]
		).toBe(0);
		expect(
			timeline({
				frame: 0,
				first,
				layerIndex: 0,
				adjustValues: [{ key: "effects_adjust_color", value: 1 }],
			})[0]
		).toBe(1);
	});
	it("sends the final progress to the square shader and holds no previous audio on silent draws", () => {
		const fragment = Buffer.from(
			"exports.source=\x60varying vec2 vUv; uniform float progress; void main(){gl_FragColor=vec4(vUv,progress,1.);}\x60;"
		);
		const graph = bassGraph({
			width: 1920,
			height: 1080,
			values: [0.3, 0.8, 0, 0.5, 0.3, 0.4],
			data: {
				fragment,
				stages: Array<typeof fragment>(6).fill(fragment),
				textures: [],
				animation: undefined,
				kernel: undefined,
				kernelVertex: undefined,
			},
		});
		expect(graph.passes[0]).toMatchObject({
			width: 1024,
			height: 1024,
			mesh: { vertices: 202, indices: 600 },
			uniforms: { glitchIntensity: 0.4, jitterSpeed: 12 },
		});
		expect(graph.passes[0].uniforms.colorSplit).toBeCloseTo(0.024);
		const frame = { seconds: 1, duration: 5, time: 1 };
		expect(
			graph.timing({ ...frame, spectrum: Float32Array.of(0.4) }).readFloatLE(0)
		).toBeCloseTo(0.4);
		expect(graph.timing(frame).readFloatLE(0)).toBe(0);
	});
});
