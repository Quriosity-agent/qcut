// @vitest-environment node
import { describe, expect, it } from "vitest";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { flightExposure } from "../qcut-independent-effect/layer-flight-exposure.js";
import {
	isOverlap,
	overlapGraph,
} from "../qcut-independent-effect/layer-overlap.js";
import { LAYER_OVERLAP_PRESETS } from "../qcut-independent-effect/layer-overlap-presets.js";
const canvas = { width: 320, height: 180 };
function example() {
	const layout: string[] = [],
		tracks: string[] = [];
	function key({ name, value }: { name: string; value: string }) {
		tracks.push(`["${name}"]={{{0,0,1,1},{0,3},{{${value}},{${value}}}}}`);
	}
	for (const id of [662, 47, 816, 341, 342, 489, 491]) {
		const stem = "LumiAnimSeqLoadAndCrop_" + id + "-effect0";
		layout.push(
			`["${stem}"]={specify_16_9=true,position_16_9={.5,.5},pivot_16_9={.5,.5},scale_16_9=1,opacity_16_9=1,rotation_16_9=0,cropType_16_9=1,edgeType_16_9=3}`
		);
		if ([662, 47].includes(id))
			key({ name: stem + "#scale_16_9#number", value: ".75" });
		if ([662, 816].includes(id))
			key({ name: stem + "#globalScale#number", value: ".8" });
		if ([341, 342, 489, 491].includes(id))
			key({ name: stem + "#position_16_9#vector", value: ".3,.4" });
	}
	for (const stem of [
		"47-trs",
		"662-trs-matte-blend",
		"816-trs-blend",
		"249-trs-matte-blend",
	])
		key({ name: "LumiLayer_" + stem + "#position#vector", value: "256,256,0" });
	for (const axis of ["x", "y"])
		key({
			name: "LumiLayer_250-trs-matte-blend#" + axis + "Position#number",
			value: "256",
		});
	for (const field of ["exposure", "grayscaleCorrection"])
		key({ name: "LumiExposure_662-effect1#" + field + "#number", value: "1" });
	return Buffer.from(
		"local ae_attribute={" +
			layout.join(",") +
			"}\nlocal ae_keyframes={" +
			tracks.join(",") +
			"}"
	);
}
const frame = { time: 0.25, duration: 5, seconds: 0.25 };
function draw({ size }: { size?: number }) {
	const material = Buffer.from(
		"uniform mat4 u_mvMat;uniform mat4 u_pMat; uniform float u_alpha;void main(){gl_FragColor=texture2D(u_sourceTexture,uv0)*u_alpha;}"
	);
	const empty = Buffer.from("void main(){}");
	return overlapGraph({
		...canvas,
		animation: example(),
		values: [undefined, size],
		stages: [material, empty, empty, empty, empty],
	});
}
describe("overlapping photographs", () => {
	it("keeps alpha cutouts ahead of the thin border", () => {
		expect(isOverlap("overlap-photos")).toBe(true);
		expect(LAYER_OVERLAP_PRESETS[0].textures.map((p) => p.name)).toEqual([
			"01.jpg",
			"02.png",
			"04.png",
			"03.png",
		]);
	});
	it("shares the first blur and preserves brightness order on the second", () => {
		const graph = draw({});
		const dark = graph.passes.filter((p) => p.uniforms.u_intensity === -0.25);
		expect(dark).toHaveLength(2);
		const white = graph.passes.find((p) => Number(p.uniforms.u_intensity) > 0);
		expect(white?.inputs.u_inputTexture).toBe(dark[0].inputs.u_inputTexture);
		expect(dark[0].inputs.u_inputTexture).toBeGreaterThan(0);
		expect(dark[1].inputs.u_inputTexture).toBe(0);
		expect(
			graph.passes.filter((p) => p.uniforms.u_enableMatte === 1)
		).toHaveLength(3);
	});
	it("treats zero size as an explicit edit", () => {
		expect(draw({}).timing(frame).readFloatLE(0)).toBeCloseTo(0.6);
		expect(draw({ size: 0 }).timing(frame).readFloatLE(0)).toBe(0);
		expect(draw({ size: 1 }).timing(frame).readFloatLE(0)).toBeCloseTo(1.2);
	});
	it("samples grayscale and exposure together without changing constant correction", () => {
		const graph = layerGraph(canvas);
		const bytes = Buffer.from("uniform float u_redGrayscaleCorrection;");
		const config = { graph, bytes, layer: 0, exposure: () => 1.5 };
		flightExposure(config);
		flightExposure({ ...config, correction: ({ time }) => 1 + time });
		const packet = graph.timing(frame);
		expect(graph.passes[0].uniforms.u_redGrayscaleCorrection).toBe(1);
		expect(graph.passes[1].source).toContain("qClock.y");
		expect([32, 36].map((offset) => packet.readFloatLE(offset))).toEqual([
			1.5, 1.25,
		]);
	});
});
