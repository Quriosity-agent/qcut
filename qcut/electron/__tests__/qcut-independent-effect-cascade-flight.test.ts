// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	layerGraph,
	type LayerGraph,
} from "../qcut-independent-effect/layer-composition.js";
import { cascadeGlow } from "../qcut-independent-effect/layer-cascade-glow.js";
import {
	flightGraph,
	isFlight,
} from "../qcut-independent-effect/layer-flight.js";
import { LAYER_FLIGHT_CASCADE_PRESETS } from "../qcut-independent-effect/layer-flight-cascade-presets.js";

const dimensions = { width: 853, height: 481 };
const shader = Buffer.from("uniform int u_GLOWSAMPLE;");
const stages = Array.from({ length: 14 }, () => shader);
const row = ({ channels }: { channels: Record<string, number[]> }) => {
	const entries = Object.entries(channels).map(([name, values]) => {
		const point = "{" + values.join(",") + "}";
		return (
			"['" +
			name +
			"']={{{0,0,1,1},{0,5},{" +
			point +
			"," +
			point +
			"},{6417},{2}}}"
		);
	});
	return Buffer.from("local ae_keyframes={" + entries.join(",") + "}");
};
function sample({
	graph,
	seconds = 1,
	slot = 0,
	channel = 0,
	duration = 4,
}: {
	graph: LayerGraph;
	seconds?: number;
	slot?: number;
	channel?: number;
	duration?: number;
}) {
	return graph
		.timing({ time: seconds, seconds, duration })
		.readFloatLE(slot * 32 + channel * 4);
}
describe("Cascaded motion effects", () => {
	it("keeps each chain pinned to its own textures, shaders and animation", () => {
		for (const profile of LAYER_FLIGHT_CASCADE_PRESETS) {
			expect(isFlight(profile.kind)).toBe(true);
			for (const asset of [
				profile.animation,
				profile.fragment,
				...profile.stages,
				...profile.textures,
			]) {
				expect(asset.size).toBeGreaterThan(0);
				expect(asset.sha256).toMatch(/^[\da-f]{64}$/);
			}
		}
	});
	it("connects eight pairs of passes to the screen composite at quarter resolution", () => {
		const graph = layerGraph(dimensions);
		const output = cascadeGlow({
			graph,
			...dimensions,
			layer: 0,
			material: stages,
			radius: 118,
			gamma: 2.1722,
			threshold: 0.63,
			smooth: 0.84,
			exposure: () => 0.4,
			intensity: () => 0.35,
		});
		expect(output).toBe(18);
		expect(graph.passes[0]).toMatchObject({ width: 213, height: 120 });
		expect(
			Array.from({ length: 8 }, (_, i) => sample({ graph, slot: 1 + i * 2 }))
		).toEqual([0, 1, 3, 4, 4, 4, 4, 4]);
		for (let i = 1; i <= 8; i++)
			expect(graph.passes[17].inputs["u_glowBlurTex" + i]).toBe(1 + i * 2);
		expect(sample({ graph, slot: 17 })).toBeCloseTo(0.4);
		expect(sample({ graph, slot: 17, channel: 1 })).toBeCloseTo(0.35);
	});
	it("rejects a missing animated sample count", () => {
		expect(() =>
			cascadeGlow({
				graph: layerGraph(dimensions),
				...dimensions,
				layer: 0,
				material: [shader, Buffer.from(""), shader],
				radius: 118,
				gamma: 2,
				threshold: 0,
				smooth: 0,
				exposure: () => 0,
				intensity: () => 0,
			})
		).toThrow("sample count");
	});
	it("holds the authored chromatic pose on short clips and releases it at the composition end", () => {
		const { graph, timing } = flightGraph({
			width: 1920,
			height: 1080,
			kind: "color-shake",
			values: [0.5, 0.3],
			stages: stages.slice(0, 5),
			animation: row({
				channels: {
					"LumiBulge_79-effect0#bulge_height#number": [0.04],
					"LumiLayerTransform_79-trs#position#vector": [540, 898.9095122058387],
					"LumiLayerTransform_79-trs#scale#vector": [105.14709279988892],
					"LumiLayerTransform_79-trs#rotation#number": [1.2838883882757213],
					"LumiDeepGlow_17-effect0#exposure#number": [1],
					"LumiDeepGlow_17-effect0#glowIntensity#number": [0.35],
					"LumiLayerTransform_21-trs#opacity#number": [20],
					"LumiLayerTransform_25-trs#opacity#number": [0],
				},
			}),
		});
		const matrix = Array.from({ length: 8 }, (_, channel) =>
			sample({ graph, slot: 1, channel })
		);
		expect(matrix).toEqual([
			5.190826892852783, 0.06543895602226257, -0.20681941509246826,
			5.190826416015625, 0, 0.3142322897911072, 0, 4.937967777252197,
		]);
		expect(graph.passes[1].inputs).toEqual({ layer: 1 });
		expect(sample({ graph, slot: 1, channel: 5, seconds: 4 })).toBe(0);
		expect(timing).toMatchObject({ speed: 0.3, duration: 3 });
		expect(sample({ graph, duration: 2, seconds: 1.9 })).toBeCloseTo(0.04);
		expect(sample({ graph, seconds: 3.9 })).toBeCloseTo(0.02);
		expect(sample({ graph, seconds: 4 })).toBe(0);
	});
	function flash({ frameRate }: { frameRate?: number }) {
		return flightGraph({
			...dimensions,
			kind: "flash-flight",
			frameRate,
			values: [1, 0.25, 0.25, 0.25],
			stages,
			animation: row({
				channels: {
					"LumiLayer_56-trs#p0_position#vector": [648, 960],
					"LumiLayer_56-trs#p0_scale#vector": [120],
					"LumiExposure_90-effect0#exposure#number": [1],
					"LumiDeepGlow_92-effect0#exposure#number": [1],
					"LumiSGlow_92-effect1#brightness#number": [1],
					"LumiDirectionBlur_117-effect0#angle#number": [30],
					"LumiDirectionBlur_117-effect0#intensity#number": [20],
					"LumiLayer_120-trs-blend#scale#vector": [100],
					"LumiLayer_120-trs-blend#opacity#number": [100],
				},
			}),
		});
	}
	it.each([
		undefined,
		0,
		-1,
		Number.NaN,
		Number.POSITIVE_INFINITY,
	])("uses the 30 fps shutter fade when the session supplies %s fps", (frameRate) => {
		const { graph } = flash({ frameRate });
		const position = { seconds: 3.9, channel: 2 };
		const expected = sample({ ...flash({ frameRate: 30 }), ...position });
		expect(expected).toBeCloseTo(0.54444, 3);
		expect(sample({ graph, ...position })).toBe(expected);
	});
	it("applies flash speed twice and reconstructs the prior frame fade after a seek", () => {
		const { graph, timing } = flash({ frameRate: 20 });
		expect(timing).toMatchObject({ initialSpeed: 4, duration: 5 });
		expect(sample({ graph })).toBeCloseTo(1.05);
		const shifted = sample({ graph, seconds: 3.9, channel: 2 });
		expect(shifted).toBeCloseTo(0.55, 3);
		expect(sample({ graph, seconds: 2, channel: 2 })).toBeCloseTo(0.6);
		expect(sample({ graph, seconds: 3.9, channel: 2 })).toBe(shifted);
	});
});
