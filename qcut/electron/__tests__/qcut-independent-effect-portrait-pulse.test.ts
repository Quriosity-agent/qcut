// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	pulseGraph,
	type PulseOptions,
} from "../qcut-independent-effect/portrait-pulse.js";
import { PORTRAIT_PULSES } from "../qcut-independent-effect/portrait-pulse-presets.js";

const script = Buffer.from(`local ae_keyframes={
['LumiExposure_77-effect0#exposure#number']={{{.1,.1,.9,.9},{0,3},{{-1},{1}}}},
['LumiMotionBlur2D_105-effect0#rotate#number']={{{.1,.1,.9,.9},{0,3},{{15},{15}}}},
['LumiMotionBlur2D_105-effect0#position#vector']={{{.1,.1,.9,.9},{0,3},{{.6,.85937},{.6,.85937}}}},
['LumiTurbulentNoise_146-effect0#brightness#number']={{{.1,.1,.9,.9},{0,3},{{-.15},{.14}}}},
['LumiTurbulentNoise_146-effect0#evolution#number']={{{.1,.1,.9,.9},{0,3},{{50},{140}}}}
}`);
function setup({
	layout,
	values = [],
}: {
	layout: PulseOptions["profile"]["layout"];
	values?: number[];
}): PulseOptions {
	const profile = PORTRAIT_PULSES.find((p) => p.layout === layout);
	if (!profile) throw new Error("Missing portrait pulse profile");
	return {
		width: 1080,
		height: 1920,
		profile,
		script,
		values,
		shaders: profile.shaders.map(() =>
			Buffer.from("varying vec2 uv0; void main(){}")
		),
	};
}
const start = { seconds: 0, time: 0, duration: 6 };
describe("portrait pulse materials", () => {
	it("separates the high-resolution cutout from the half-resolution noise texture", () => {
		const graph = pulseGraph(setup({ layout: "glitch" }));
		expect(graph.passes[0]).toMatchObject({ width: 540, height: 960 });
		expect(graph.passes[2].uniforms).toMatchObject({
			u_sampleX: 64,
			u_stepX: 0.001,
		});
		expect(graph.passes[3].uniforms).toMatchObject({
			u_threshold: 0.5,
			u_feather: 0.8,
		});
		expect(graph.passes[4].uniforms.u_horizontalIntensity).toBeCloseTo(0.1);
		expect(graph.passes[5].uniforms.u_horizontalIntensity).toBeCloseTo(-0.1);
		expect(graph.passes.at(-2)?.uniforms.u_glowColor).toEqual([
			1, 0.94901961, 0.745098,
		]);
	});
	it("rewinds both noise channels at the speed-adjusted loop boundary", () => {
		const graph = pulseGraph(setup({ layout: "glitch", values: [1] }));
		const first = graph.timing(start);
		// Ten Bezier bisections leave the middle sample just above the midpoint.
		expect(first.readFloatLE(0)).toBeCloseTo(-0.15);
		expect(first.readFloatLE(4)).toBeCloseTo(50 / 90);
		expect(
			graph.timing({ ...start, seconds: 0.75 }).readFloatLE(4)
		).toBeCloseTo(1.0562147, 6);
		expect(graph.timing({ ...start, seconds: 1.5 })).toEqual(first);
	});
	it("maps brightness, exposure and pivot-relative motion independently", () => {
		const sample = ({ values }: { values: number[] }) => {
			const graph = pulseGraph(setup({ layout: "tremor", values }));
			const data = graph.timing(start);
			const index = (graph.passes.length - 1) * 32;
			return [
				data.readFloatLE(5 * 32),
				data.readFloatLE(index - 32),
				data.readFloatLE(index + 8),
				data.readFloatLE(index + 24),
			];
		};
		const [power, exposure, x, rotation] = sample({
			values: [0.2, 0.5, 0.2, 0.3],
		});
		expect(power).toBeCloseTo(1.176);
		expect(exposure).toBeCloseTo(-1);
		expect(x).toBeCloseTo(0.7);
		expect(rotation).toBeCloseTo(Math.PI / 30);
		expect(sample({ values: [0, 0, 0, 0] }).map((n) => Math.abs(n))).toEqual([
			0, 0, 0.5, 0,
		]);
		expect(sample({ values: [] })[0]).toBeCloseTo(1.4);
	});
	it("rejects incomplete profiles and out-of-range controls", () => {
		const options = setup({ layout: "tremor" });
		expect(() => pulseGraph({ ...options, shaders: [] })).toThrow(RangeError);
		expect(() => pulseGraph({ ...options, width: 0 })).toThrow(RangeError);
		for (const value of [Number.NaN, Infinity, -0.01, 1.01])
			expect(() => pulseGraph({ ...options, values: [value] })).toThrow(
				RangeError
			);
	});
});
