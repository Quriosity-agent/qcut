// @vitest-environment node
import { describe, it, expect } from "vitest";
import {
	exposureMotion,
	panMoving,
} from "../qcut-independent-effect/face-camera-time.js";
import {
	panMotion,
	facePanGraph,
} from "../qcut-independent-effect/face-pan-camera.js";
import { protectFace } from "../qcut-independent-effect/face-camera-mask.js";
import { faceExposureGraph } from "../qcut-independent-effect/face-exposure.js";
import { elasticMotion } from "../qcut-independent-effect/face-elastic-motion.js";
import { faceElasticGraph } from "../qcut-independent-effect/face-elastic.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";

const size = { width: 1080, height: 1920 };
const first = { seconds: 0, time: 0, duration: 6 };
const pan = Buffer.from(`local AE={
 ["ADBE Position_23"]={k={{0,540,540,0}},s={}},
 ["ADBE Scale_27"]={k={{0,100,100,100}},s={}},
 ["ADBE Rotate X_29"]={k={{0,0}},s={}},
 ["ADBE Rotate Y_30"]={k={{0,0}},s={}},
 ["ADBE Exposure2-0003"]={k={{0,0.5}},s={}},
 ["ADBE Gaussian Blur 2-0001_12"]={k={{0,200}},s={}},
 ["ADBE Gaussian Blur 2-0001_17"]={k={{0,30}},s={}},
}`);
const bounce = Buffer.from(`self.AE = {
 ["ADBE Position_3"]={k={{0,376,635}},s={}},
 ["ADBE Motion Blur-0002_3"]={k={{0,8}},s={}},
 ["ADBE IE-92959d1fb849aa97f8ff858-0001_2"]={k={{0,0}},s={}},
 ["ADBE IE-92959d1fb849aa97f8ff858-0002_3"]={k={{0,3}},s={}},
 ["ADBE IE-92959d1fb849aa97f8ff858-0004_5"]={k={{0,-36}},s={}},
 ["ADBE Geometry2-0003_15"]={k={{0,125}},s={}},
 ["ADBE IE-4b0df5c7b7f7374f12ba496-0003_14"]={k={{0,1}},s={}},
 ["ADBE IE-5a1ff1b7caffac514aaba44-0001_21"]={k={{0,2}},s={}},
}`);

describe("face-protected cameras", () => {
	it("keeps panel settings separate from an uninitialized dual-stage blur", () => {
		const defaults = exposureMotion({ values: [], seconds: 0 });
		expect(defaults).toMatchObject({
			zoom: 4,
			grade: 1,
			light: 2.5,
			threshold: 50,
			radius: 8.0005,
			finished: false,
		});
		const animation = exposureMotion({
			values: [0.5, 0.7, 0.7, 1 / 3],
			seconds: 0.25,
		});
		expect(animation.zoom).toBeCloseTo(1.79166667);
		expect(animation.grade).toBeCloseTo(0.678125);
		expect(animation.light).toBeCloseTo(1.840625);
		expect(animation.threshold).toBeCloseTo(48.43753125);
	});
	it("stops after both zoom and light end, respecting the speed setting", () => {
		expect(
			exposureMotion({ values: [1, 1, 1, 1], seconds: 1.1 }).finished
		).toBe(false);
		expect(
			exposureMotion({ values: [1, 1, 1, 1], seconds: 1.2 }).finished
		).toBe(true);
		expect(exposureMotion({ values: [0, 0, 0, 0], seconds: 3 }).finished).toBe(
			false
		);
		expect(exposureMotion({ values: [0, 0, 0, 0], seconds: 4 }).finished).toBe(
			true
		);
	});
	it("maps the tracked pan onto the neutral plane without losing blur controls", () => {
		const values = [0.4, 1, 0.3, 0.9];
		const { at, filter } = panMotion({ ...size, animation: pan, values });
		const state = at(first);
		expect(state.project.map(Math.abs)).toEqual([1, 0, 0, 0, 1, 0, 0, 0]);
		expect(filter).toBe(0.9);
		expect(state.brightness).toBeCloseTo(4.2);
		expect(state.exposure).toBeCloseTo(0.2);
		expect(state.horizontal).toBe(60);
		expect(state.vertical).toBe(9);
		expect(panMoving({ values, seconds: 1.79 })).toBe(true);
		expect(panMoving({ values, seconds: 1.81 })).toBe(false);
		expect(panMoving({ values: [], seconds: 0.61 })).toBe(false);
	});
	it("attenuates all eight elastic camera tracks at the host tail", () => {
		const at = elasticMotion({ ...size, animation: bounce, values: [] });
		const state = at(first);
		expect(state.translate).toEqual([-16 / 720, -5 / 1280]);
		expect(state.step).toBeCloseTo(1 / 720);
		expect(state.field).toEqual([3, 0, 1]);
		expect(state.stretch).toBeCloseTo(1.25);
		expect(state.brightness).toBe(1);
		expect(state.exposure).toBe(2);
		const dim = at({ ...first, seconds: 5.85 });
		expect(dim.threshold).toBeCloseTo(0.295);
		expect(dim.field[1]).toBeCloseTo(-0.5);
		expect(dim.stretch).toBeCloseTo(1.125);
		expect(dim.brightness).toBeCloseTo(0.5);
		expect(dim.exposure).toBeCloseTo(1);
		expect(at(first)).toEqual(state);
	});
	it("treats transparent gaps as unprotected in both coverage samplers", () => {
		for (const name of ["maskTex", "maskImageTexture"]) {
			const source = protectFace({
				source: `void main(){float m=texture2D(${name}, uv).g;}`,
			});
			expect(source).toContain("m.g+1.-m.a");
			expect(source).toContain(`qMask(texture2D(${name},uv))`);
		}
		expect(() => protectFace({ source: "void main(){}" })).toThrow(
			"coverage sampler"
		);
	});
	it("rejects partial graphs before any rendering", () => {
		const graph = layerGraph(size);
		for (const render of [facePanGraph, faceExposureGraph, faceElasticGraph]) {
			expect(() =>
				render({ ...size, graph, coverage: 0, shaders: [], values: [] })
			).toThrow(/Incomplete/);
		}
		expect(graph.passes).toHaveLength(0);
	});
});
