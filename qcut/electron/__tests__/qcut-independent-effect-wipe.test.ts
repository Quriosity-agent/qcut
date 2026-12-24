// @vitest-environment node
import { describe, expect, it } from "vitest";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { softGlow } from "../qcut-independent-effect/layer-soft-glow.js";
import { shadowPass } from "../qcut-independent-effect/layer-shadow.js";
import {
	rampedSettings,
	wipeGraph,
	wipeDuration,
} from "../qcut-independent-effect/layer-wipe.js";

const materials = Array.from({ length: 7 }, () =>
	Buffer.from("varying vec2 v_uv;")
);
const animation = Buffer.from(
	"local ae_keyframes = {" +
		[
			"LumiAnimSeqLoadAndCrop_34-effect0#scale_1_1#number",
			...[
				"34-effect1",
				"34-effect2",
				"40-effect1",
				"31-effect2",
				"90501-effect0",
				"90501-effect1",
			].flatMap((id) =>
				["progress", "rotation"].map(
					(channel) => "LumiLinearWipe_" + id + "#" + channel + "#number"
				)
			),
		]
			.map(
				(name) => "['" + name + "']={{{0,0,1,1},{0,3},{{1},{2}},{6417},{1}}}"
			)
			.join(",") +
		"}"
);
const canvas = { width: 3840, height: 2160 };
const options = { ...canvas, animation, materials, values: [] };
describe("Lumi wipe and shadow passes", () => {
	it("keeps omitted ramp controls separate from explicit zero", () => {
		expect(rampedSettings({ values: [] })).toEqual({
			strength: 150,
			quality: 0.5,
			rotation: 0,
			feather: 0.005,
			opacity: 1,
		});
		expect(rampedSettings({ values: [1, 0, 0, 0, 0, 0] })).toEqual({
			strength: 0,
			quality: 0,
			rotation: -180,
			feather: 0,
			opacity: 0,
		});
		expect(rampedSettings({ values: [0, 1, 1, 1, 1, 1] })).toEqual({
			strength: 300,
			quality: 1,
			rotation: 180,
			feather: 0.02,
			opacity: 1,
		});
	});
	it("uses 89 source frames for the bordered strip", () => {
		expect(wipeDuration({ kind: "slide-strip" }) * 30).toBe(89);
		expect(wipeDuration({ kind: "rotating-strip" })).toBe(3);
	});
	for (const kind of [
		"haze-wipe",
		"ramped-wipe",
		"slide-strip",
		"rotating-strip",
	] as const) {
		it("keeps " + kind + " within the 4K frame buffer budget", () => {
			const graph = wipeGraph({ ...options, kind });
			const bytes = graph.passes.reduce(
				(sum, pass) =>
					sum +
					(pass.width ?? canvas.width) * (pass.height ?? canvas.height) * 4,
				canvas.width * canvas.height * 4
			);
			expect(bytes).toBeLessThan(512 * 1024 * 1024);
			expect(graph.passes.at(-1)?.inputs.rendered).toBe(
				graph.passes.length - 1
			);
		});
	}
	it("finishes all FXAA search steps without changing the last defined tap", () => {
		const shaders = [...materials];
		shaders[5] = Buffer.from(
			"float QUALITY[10]; void main(){ QUALITY[6] = 8.0; }"
		);
		const graph = wipeGraph({
			...options,
			kind: "rotating-strip",
			materials: shaders,
		});
		const fxaa = graph.passes.find(
			(pass) => pass.inputs.inputImageTexture !== undefined
		);
		expect(fxaa?.source).toContain("QUALITY[6] = 8.0;");
		for (const index of [7, 8, 9])
			expect(fxaa?.source).toContain("QUALITY[" + index + "] = 0.0;");
	});
	it("replays the zero-sized fill only at clip start, including seeks", () => {
		const graph = wipeGraph({ ...options, kind: "rotating-strip" });
		const row = (seconds: number) =>
			graph.timing({ seconds, duration: 6, time: 0 }).readFloatLE(0);
		expect([0, 1 / 30, 3, 0].map(row)).toEqual([0, 1, 1, 0]);
	});
	it("preserves the packed silhouette for hard shadows without sampling a zero-width Gaussian", () => {
		const size = { width: 1080, height: 1920 };
		const graph = layerGraph(size);
		const layer = shadowPass({
			...size,
			graph,
			materials,
			layer: 0,
			mask: -1,
			angle: 45,
			distance: 10,
			radius: 0,
			opacity: 0.4,
		});
		expect(layer).toBe(2);
		expect(graph.passes[0].uniforms.u_scale).toBe(1);
		expect(graph.passes[1].inputs.u_shadowTexture).toBe(1);
		expect(graph.passes[1].uniforms.u_opacity).toBe(0.4);
	});
	it("uses the short edge for blur distance and the design width for padding", () => {
		const size = { width: 720, height: 1280 };
		const graph = layerGraph(size);
		shadowPass({
			...size,
			graph,
			materials,
			layer: 0,
			mask: -1,
			angle: 135,
			distance: 30,
			radius: 60,
			opacity: 0,
			onlyShadow: true,
		});
		expect(graph.passes.map((p) => p.uniforms.u_dir)).toEqual([
			undefined,
			[1, 0],
			[0, 1],
			undefined,
		]);
		expect(graph.passes[1].uniforms.u_radius).toBe(54);
		expect(graph.passes[3].inputs).toEqual({
			u_inputTexture: 0,
			u_shadowTexture: 3,
			u_shadowMaskTexture: -1,
		});
		expect(graph.passes[3].uniforms).toMatchObject({
			u_inputOpacity: 0,
			u_distance: 20,
			u_screenSize: [1080, 1920],
			u_scale: 0.9,
			u_opacity: 0,
		});
	});
	it("extracts highlights before reducing and scales low radius gain quadratically", () => {
		const size = { width: 3, height: 1 },
			graph = layerGraph(size);
		softGlow({
			...size,
			graph,
			materials,
			layer: 0,
			threshold: 0.9,
			exposure: 2,
			amount: 10,
			quality: 0.4,
		});
		const [key, reduced, x, y, blend] = graph.passes;
		expect(key.uniforms.u_thresholdLow).toBe(0.9);
		expect(reduced).toMatchObject({ width: 2, height: 1 });
		expect(x.uniforms.u_stepX).toBeGreaterThan(0);
		expect(y.uniforms.u_exposure).toBe(0.5);
		expect(blend.inputs).toEqual({ u_inputTexture: 0, u_glowTexture: 4 });
	});
});
