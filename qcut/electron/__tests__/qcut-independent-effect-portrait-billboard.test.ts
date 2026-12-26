import { describe, it, expect } from "vitest";
import { billboardGraph } from "../qcut-independent-effect/portrait-billboard.js";
import { PORTRAIT_BILLBOARDS } from "../qcut-independent-effect/portrait-billboard-presets.js";
import {
	requiresBodyCamera,
	matteOptions,
} from "../qcut-independent-effect/vision-capture.js";

const profile = PORTRAIT_BILLBOARDS[0];
const sample = {
	points: Array.from({ length: 106 }, () => ({ x: 0, y: 0 })),
	camera: [1, 0, 0, 0, 1, 0, 0, 0, 1, 1.6, 10, -32],
};
const inputs = {
	profile,
	width: 1080,
	height: 1920,
	readFace: () => sample,
	values: [],
	shaders: profile.shaders.map(() =>
		Buffer.from(
			"varying vec2 uv0; varying vec2 uv1; uniform float _alpha; void main(){gl_FragColor=vec4(_alpha);}"
		)
	),
};
const stamp = { seconds: 0, duration: 4, time: 0 };

describe("camera caption with a portrait matte", () => {
	it("orders a camera layer behind the subject and keeps its foreground sequence independent", () => {
		expect(requiresBodyCamera({ profile })).toBe(true);
		expect(matteOptions({ profile })).toEqual({
			backend: "portrait-effect",
			short: 360,
		});
		const graph = billboardGraph({ ...inputs, values: [0.6, 0.5, 0.35, 0.75] });
		expect(graph.passes[0]).toMatchObject({
			inputs: { _MainTex: -2, video: 0 },
			uniforms: { qOpacity: 0.35 },
		});
		expect(graph.passes[1].inputs).toEqual({
			u_input: 0,
			u_MaskTex: -1,
			u_albedo: 1,
		});
		expect(graph.passes[2]).toMatchObject({
			inputs: { basic: 2, _MainTex: -3 },
			uniforms: { u_alpha: 0.75 },
		});
		expect(graph.passes[2].source).toContain("vec2(1.-vUv.y,1.-vUv.x)");
		expect(graph.indices({ seconds: 1.5 })).toEqual({
			clips: [],
			streams: [24, 24],
		});
		expect(graph.indices({ seconds: 79 / 16 }).streams).toEqual([31, 0]);
		expect(graph.indices({ seconds: 4.875 }).streams).toEqual([30, 78]);
		expect(graph.indices({ seconds: 830 / 24 }).streams).toEqual([73, 0]);
	});
	it("projects at the captured depth and clears the plane when tracking is lost", () => {
		let found = true;
		const graph = billboardGraph({
			...inputs,
			readFace: () => (found ? sample : null),
		});
		expect(graph.timing(stamp).readFloatLE(0)).toBeCloseTo(
			32 / (1.778 * 30 * (32 / 9))
		);
		found = false;
		expect(graph.timing(stamp).every((x) => x === 0)).toBe(true);
		const hidden = billboardGraph({
			...inputs,
			values: [undefined, undefined, 0],
		});
		expect(hidden.timing(stamp).every((x) => x === 0)).toBe(true);
	});
	it("rejects a missing camera reader, shader or invalid setting", () => {
		for (const change of [
			{ readFace: undefined },
			{ shaders: [] },
			{ height: 0 },
			{ values: [1.1] },
			{ values: [0, 0, Number.NaN] },
		])
			expect(() => billboardGraph({ ...inputs, ...change })).toThrow(
				RangeError
			);
	});
});
