// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	instantGraph,
	isInstant,
} from "../qcut-independent-effect/layer-instant.js";
import { LAYER_INSTANT_PRESETS } from "../qcut-independent-effect/layer-instant-presets.js";
import { filmGrain } from "../qcut-independent-effect/layer-grain.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";

function instant({
	width = 480,
	height = 640,
	values = [],
}: {
	width?: number;
	height?: number;
	values?: number[];
} = {}) {
	const keys = [
		"LumiBokehBlurDeprecated_2212-effect2#sample",
		"LumiLinearWipe_2212-effect3#progress",
		"LumiLinearWipe_2212-effect3#feather",
	];
	const tracks = keys
		.map(
			(key) =>
				"['" +
				key +
				"#number']={{{0.2,0.2,0.8,0.8},{0,1},{{1},{0}},{6417},{0}}}"
		)
		.join(",");
	const animation = Buffer.from("local ae_keyframes={" + tracks + "}");
	const stages = Array.from({ length: 12 }, () => Buffer.from("void main(){}"));
	stages[6] = Buffer.from(
		"uniform float u_progress;uniform float u_rotation;uniform float u_feather;void main(){}"
	);
	return instantGraph({ width, height, animation, stages, values });
}
describe("instant photo developer", () => {
	it("pins the color tables separately from the picture frame", () => {
		const [preset] = LAYER_INSTANT_PRESETS;
		expect(isInstant(preset.kind)).toBe(true);
		expect(isInstant("instant")).toBe(false);
		expect(preset.stages).toHaveLength(11);
		expect(preset.textures).toHaveLength(6);
		for (const pin of [
			preset.fragment,
			preset.animation,
			...preset.textures,
			...preset.stages,
		]) {
			expect(pin.sha256).toMatch(/^[0-9a-f]{64}$/);
		}
	});
	it("reduces just the grain above 360 pixels with separate full-size combine", () => {
		const { passes } = instant();
		expect(passes[0].uniforms.u_featherPower).toBeCloseTo(5.709458, 5);
		expect(passes[1]).toMatchObject({
			width: 372,
			height: 496,
			uniforms: { u_onlyNoise: 1 },
		});
		expect(passes[2].inputs).toEqual({ u_inputTexture: 1, u_noiseTexture: 2 });
		expect(passes[2].uniforms.u_intensity).toBe(0.05);
		expect(passes[2].width).toBeUndefined();
		expect(passes[7].source).toContain("u_feather (qClock.z)");
		expect(passes[9].inputs.combineLut).toBe(-1);
		expect(passes[10].inputs).toEqual({ lut: 10, inputImage: 9 });
		expect(passes[11].inputs).toMatchObject({ pLut1: -2, nLut2: -5 });
		expect(passes[12].inputs).toMatchObject({ layer: -6, background: 12 });
		expect(passes[13].inputs).toEqual({ original: 0, rendered: 13 });
	});
	it("keeps a 360px image at its original resolution and preserves zero settings", () => {
		const graph = instant({ width: 360, height: 640, values: [0, 0, 0, 0] });
		expect(graph.passes[1].uniforms.u_onlyNoise).toBe(0);
		expect(graph.passes[1].width).toBeUndefined();
		expect(graph.passes[7].uniforms.u_intensity).toBe(1);
		expect(graph.passes[8].uniforms.intensityTemperature).toBeCloseTo(0);
		const slots = graph.timing({ time: 0.25, duration: 10, seconds: 0.25 });
		expect(slots.readFloatLE(11 * 32 + 28)).toBe(0);
		expect(slots.readFloatLE(6 * 32 + 8)).toBeCloseTo(0.75, 2);
	});
	it.each([
		-1,
		1.2,
		Number.NaN,
	])("rejects invalid grain quality %s", (quality) => {
		const plan = { width: 1080, height: 1920 };
		const bytes = Buffer.from("void main(){}");
		expect(() =>
			filmGrain({
				...plan,
				graph: layerGraph(plan),
				bytes,
				scale: 1,
				intensity: 1,
				combine: 0,
				reduction: { quality, bytes },
			})
		).toThrow(/quality/);
	});
});
