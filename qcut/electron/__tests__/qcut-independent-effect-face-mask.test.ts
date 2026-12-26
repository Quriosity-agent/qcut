import {
	blossomLens,
	blossomMaterial,
} from "../qcut-independent-effect/face-blossom.js";
import { matteOptions } from "../qcut-independent-effect/vision-capture.js";
import { describe, it, expect } from "vitest";
import {
	glitterAngle,
	glitterMaterial,
} from "../qcut-independent-effect/face-mask.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { MASK_PROFILES } from "../qcut-independent-effect/face-mask-presets.js";
import { effectControls } from "../qcut-independent-effect/profiles.js";

function scene({ width = 480, height = 640 } = {}) {
	const graph = layerGraph({ width, height });
	const profile = MASK_PROFILES.find((p) => p.layout === "glitter");
	if (!profile) throw new Error("Missing glitter mask profile");
	const controls = effectControls({ profile }).map(
		({ defaultValue }) => defaultValue
	);
	const geometry = { points: Buffer.alloc(48), indices: Buffer.alloc(6) };
	const shaders = profile.shaders.map(() => Buffer.from("void main(){}"));
	return { graph, geometry, width, height, shaders, controls };
}
describe("blossom depth of field", () => {
	it("uses the effect portrait sampler with independent background and lip tables", () => {
		const profile = MASK_PROFILES.find((p) => p.layout === "blossom");
		if (!profile) throw new Error("Missing blossom profile");
		expect(matteOptions({ profile })).toEqual({
			backend: "portrait-effect",
			short: 360,
		});
		expect(profile.cubes?.length).toBe(2);
		expect(profile.streams.map((s) => s.strips[0].frames)).toEqual([
			80, 80, 80,
		]);
		const graph = layerGraph({ width: 481, height: 641 });
		const coverage = graph.stage({
			source: "",
			inputs: { original: 0 },
			uniforms: {},
		});
		const options = {
			graph,
			coverage,
			width: 481,
			height: 641,
			shaders: profile.shaders.map(() => Buffer.from("void main(){}")),
			controls: effectControls({ profile }).map((p) => p.defaultValue),
		};
		blossomMaterial(options);
		expect(graph.passes).toHaveLength(6);
		expect(graph.passes[1]).toMatchObject({
			width: 241,
			height: 321,
			inputs: { filterBg: -4, filterLips: -5, lipsMaskTexture: coverage },
		});
		expect(graph.passes[4].uniforms).toMatchObject({
			mysize: 85,
			blurSize: 0.5,
		});
		expect(graph.passes[5].inputs).toMatchObject({
			u_bg1: -6,
			u_fg1: -7,
			u_fg2: -8,
			u_mask: -9,
		});
		expect(() => blossomMaterial({ ...options, controls: [] })).toThrow(
			/Incomplete/
		);
	});
	it("keeps the short-blur branch at exactly half and the design resolution across rotations", () => {
		expect(blossomLens({ width: 480, height: 640, blur: 0.5 })).toMatchObject({
			mysize: 60,
			radius: 0.5,
			resolution: [360, 320],
		});
		expect(blossomLens({ width: 1920, height: 1080, blur: 1 })).toMatchObject({
			mysize: 121,
			radius: 0.5,
			resolution: [640, 360],
		});
		expect(blossomLens({ width: 1080, height: 1920, blur: 0 })).toMatchObject({
			radius: 0,
			resolution: [360, 960],
		});
	});
});
describe("mesh-protected glitter", () => {
	it("advances the sprite every two frames of a 25 Hz clock and supports backward seeks", () => {
		expect(glitterAngle({ seconds: 8 })).toBe(90);
		expect(glitterAngle({ seconds: 128 })).toBe(90);
		const times = [0, 1 / 24, 2 / 24, 0.16, 0.25, 0.32, 1, 0.25, 0.0799996];
		expect(times.map((seconds) => glitterAngle({ seconds }))).toEqual([
			0, 0, 45, 45, 90, 0, 0, 90, 45,
		]);
	});
	it("composites the grade and independently sampled edge under the face exclusion", () => {
		const frame = scene();
		glitterMaterial(frame);
		const { passes } = frame.graph;
		expect(passes).toHaveLength(4);
		expect(passes[0]).toMatchObject({
			depthClear: "transparent-replace",
			uniforms: { canvas: [480, 640], intensity: 2 },
		});
		expect(passes[1].uniforms.u_intensity).toBe(0.6);
		expect(passes[2].uniforms.u_intensity).toBeCloseTo(0.672, 7);
		expect(passes[3].inputs).toEqual({
			u_dst0: 2,
			u_src0: -5,
			u_msk0: 3,
			u_msk1: 1,
		});
		expect(passes[3].uniforms.u_color).toBe(0.55);
		expect(
			frame.graph
				.timing({ seconds: 0.25, time: 0.25, duration: 5 })
				.readFloatLE(96)
		).toBe(90);
	});
	it("uses the long side for extreme aspect ratios and honors zero intensity", () => {
		const frame = scene({ width: 2160, height: 480 });
		glitterMaterial({ ...frame, controls: [0, 0, 0] });
		expect(frame.graph.passes[2].uniforms.u_intensity).toBe(0);
		expect(frame.graph.passes[3].uniforms.u_sprite_size).toEqual([2160, 2160]);
		expect(() => glitterMaterial({ ...scene(), shaders: [] })).toThrow(
			/Incomplete/
		);
	});
});
