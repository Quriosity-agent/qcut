// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	flipClock,
	flipTiming,
	isFlip,
} from "../qcut-independent-effect/seek-flip.js";
import {
	layerElapsed,
	layerSpeed,
} from "../qcut-independent-effect/layer-session.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { edgeSharpen } from "../qcut-independent-effect/seek-edge-pass.js";
import { SEEK_FLIP_PRESETS } from "../qcut-independent-effect/seek-flip-presets.js";

const animation = Buffer.from(
	"local AE = {" +
		Object.entries({
			position: [540, 1000, 0],
			rotate: [20],
			scale: [150],
			exposure_intensity: [2],
			exposure_offset: [0.2],
			blur_intensity: [19],
			radial_blur: [12],
			unsharp: [500],
		})
			.map(
				([key, value]) =>
					"['" +
					key +
					"']={{{0,0,1,1},{0,90},{{" +
					value +
					"},{" +
					value +
					"}},{6417},{1}}}"
			)
			.join(",") +
		"}"
);
const size = { width: 1920, height: 1080 };
const frame = { seconds: 0.5, time: 0.5, duration: 3 };

describe("flip zoom", () => {
	it("keeps the last pose at untouched three-second boundaries", () => {
		expect(isFlip(SEEK_FLIP_PRESETS[0].kind)).toBe(true);
		const untouched = layerSpeed(flipTiming({}));
		const manual = layerSpeed(flipTiming({ speed: 1 / 3 }));
		for (const seconds of [3, 6, 30, 108]) {
			expect(layerElapsed({ seconds, speed: untouched }) % 3).toBeGreaterThan(
				2.99999
			);
			expect(layerElapsed({ seconds, speed: manual }) % 3).toBe(0);
		}
	});
	it("scales camera motion about the center without moving the light and sharpening tracks", () => {
		const native = flipClock({ ...size, values: [], animation }).at(frame);
		expect(native.motion).toEqual([960, 500, 1.5, -20]);
		expect(native.exposure).toEqual([2, 0.2]);
		expect(native.aperture).toBeCloseTo(1.2);
		expect(native.radial).toBeCloseTo(12);
		expect(native.quantity).toBeCloseTo(3);
		const half = flipClock({
			width: 1080,
			height: 1920,
			animation,
			values: [1, 0.4, 0.3],
		}).at(frame);
		expect(half.motion).toEqual([540, 940, 1.25, -10]);
		expect(half.exposure).toEqual(native.exposure);
		expect(half.quantity).toBe(native.quantity);
	});
	it("keeps the two independent gaussian kernels at the input resolution", () => {
		const graph = layerGraph(size);
		const source = Buffer.from("varying vec2 uv0;");
		const finish = Buffer.from("uniform float quantity; varying vec2 uv0;");
		const blur = Buffer.from("uniform float focus; varying vec2 uv0;");
		const out = edgeSharpen({
			...size,
			graph,
			layer: 0,
			materials: [source, source, finish],
			fullSizeBlur: blur,
			samples: 36,
			quantity: (f) => f.time * 2,
		});
		const { passes } = graph;
		for (const pass of passes.slice(0, 5)) expect(pass).toMatchObject(size);
		expect(passes[2].source).not.toContain("uniform float focus");
		expect(passes[4].source).toContain("uniform float focus");
		expect(passes[out - 1].inputs).toMatchObject({
			edgeTex: 3,
			blurTex: 5,
			u_albedo: 0,
		});
		expect(graph.timing(frame).readFloatLE((out - 1) * 32)).toBe(1);
	});
});
