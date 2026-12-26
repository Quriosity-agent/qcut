import { describe, it, expect } from "vitest";
import { fillWarmup } from "../qcut-independent-effect/face-fill-glow.js";
import { sunglasses } from "../qcut-independent-effect/face-fill.js";
import { MASK_PROFILES } from "../qcut-independent-effect/face-mask-presets.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import {
	startMesh,
	focusPaths,
} from "../qcut-independent-effect/focus-stream.js";

describe("alternating glow", () => {
	it("primes each shared surface only once across loops", () => {
		const warm = fillWarmup();
		expect(
			[0.5, 0.5, 1.2, 2.4, 2.4, 0.5].map((time) => warm({ time }))
		).toEqual([102, 0, 0, 105, 0, 0]);
		expect(fillWarmup()({ time: 0.5 })).toBe(102);
	});
	it("tracks first use even when playback begins within the layer", () => {
		const warm = fillWarmup();
		expect(warm({ time: 0 })).toBe(0);
		expect(warm({ time: 0.9 })).toBe(102);
		expect(warm({ time: 0.5 })).toBe(0);
		expect(warm({ time: 42 / 30 })).toBe(0);
		expect(warm({ time: 71 / 30 })).toBe(105);
	});
});
function fixture() {
	const width = 480,
		height = 640;
	const graph = layerGraph({ width, height });
	const geometry = { points: Buffer.alloc(48), indices: Buffer.alloc(6) };
	const shaders = [
		"void main(){}",
		"varying vec2 v_imageTexCoord; void main(){}",
		"void main(){}",
	].map((text) => Buffer.from(text));
	return { graph, width, height, geometry, shaders, controls: [0.25] };
}

describe("Lumi face fill", () => {
	it("uses a separate crowd stream for a 160px seed and 120px partial tracker", () => {
		const profile = MASK_PROFILES.find((p) => p.layout === "shades");
		expect(profile?.lumiFill).toBe(true);
		expect(profile?.requiresMatte).toBe(false);
		expect(profile?.images.map(({ width, height }) => [width, height])).toEqual(
			[[2000, 2000]]
		);
		expect(
			MASK_PROFILES.filter(
				(p) => p.layout === "blossom" || p.layout === "glitter"
			).every((p) => !p.lumiFill)
		).toBe(true);
		expect(focusPaths({ lumiFill: true, eyes: true })).toBeUndefined();
		expect(focusPaths({ lumiFill: true, mesh: false })).toBeUndefined();
		expect(() =>
			startMesh({
				width: 480,
				height: 640,
				signal: new AbortController().signal,
				lumiFill: true,
			})
		).toThrow(/Lumi fill/);
	});
	it("crops once and blends all mapped faces over the original texture", () => {
		const scene = fixture();
		sunglasses(scene);
		const { passes } = scene.graph;
		expect(passes).toHaveLength(3);
		expect(passes[0].uniforms.u_scale).toEqual([0.25, 0.25]);
		expect(passes[1].depthClear).toBe("transparent");
		expect(passes[1].inputs).toEqual({ surface: -1, u_imageTexture: 1 });
		expect(passes[1].source).toContain("1.-vUv.y");
		expect(passes[2].inputs).toEqual({ u_sourceTexture: 2, u_baseTexure: 0 });
	});
	it("keeps size zero and rejects truncated material recipes", () => {
		const scene = fixture();
		sunglasses({ ...scene, controls: [0] });
		expect(scene.graph.passes[0].uniforms.u_scale).toEqual([0, 0]);
		expect(() => sunglasses({ ...fixture(), controls: [] })).toThrow(
			/Incomplete/
		);
		expect(() =>
			sunglasses({ ...fixture(), shaders: scene.shaders.slice(1) })
		).toThrow(/Incomplete/);
	});
});
