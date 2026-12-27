// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	shutterPlane,
	shutterMotion,
} from "../qcut-independent-effect/camera-shutter-planes.js";
import { cameraShutterGraph } from "../qcut-independent-effect/camera-shutter-graph.js";

const size = { width: 1080, height: 1920 };
const flat = {
	...size,
	position: [540, 960],
	scale: [100, 100, 100],
	rotation: [0, 0],
	angle: 1,
	intensity: 1,
};
const animation =
	Buffer.from(`local AE_Motion={frameRate=30,layer0={frameCount=2,
 position={{x=540,y=960,z=0},{x=640,y=960,z=0}},
 scale={{x=100,y=100,z=100},{x=100,y=100,z=100}},
 rotate={{x=0,y=0,z=0},{x=0,y=0,z=0}}}}
local AE_Effect={
 ["BCC Fast Lens Blur-9961714_10"]={k={{0,3}},s={}},
 ["ADBE IE-5a1ff1b7caffac514aaba44-0001_2"]={k={{0,1}},s={}},
 ["ADBE WRPMESH-0003_4"]={k={{0,5}},s={}},
 ["ADBE Opacity_12"]={k={{0,10}},s={}}
}`);
const zero = { seconds: 0, duration: 4, time: 0 };
describe("S-shaped camera shutter", () => {
	it("maps the center through inverse pan, zoom and perspective", () => {
		const matrix = shutterPlane({
			...flat,
			position: [648, 768],
			scale: [200, 200, 100],
		});
		expect(matrix[0] / matrix[8]).toBeCloseTo(0.5);
		expect(matrix[2] / matrix[8]).toBeCloseTo(-0.05);
		expect(matrix[5] / matrix[8]).toBeCloseTo(-0.05);
		const tilted = shutterPlane({ ...flat, rotation: [-16, -20] });
		expect(tilted[6]).not.toBe(0);
		expect(tilted[7]).not.toBe(0);
		expect(tilted.every(Number.isFinite)).toBe(true);
	});
	it("takes 32 forward exposures and restarts the camera at a loop boundary", () => {
		const { at } = shutterMotion({
			...size,
			animation,
			values: [0.7, 0.7, 0.8, 0.5, 1, 1],
		});
		const first = at(zero);
		expect(first.planes.length).toBe(288);
		expect(first.planes[2]).toBeCloseTo(0);
		expect(first.planes[281]).toBeCloseTo(-100 / 1080);
		expect(first.samples).toBe(60);
		expect(first.warp).toBeCloseTo(-0.07);
		expect(first.exposure).toBeCloseTo(2);
		expect(first.bokeh).toBeCloseTo(1.25);
		expect(at({ ...zero, seconds: 1.5 }).planes).toEqual(first.planes);
		const still = shutterMotion({
			...size,
			animation,
			values: [0.7, 0.7, 0.8, 0.75, 0, 1],
		}).at(zero);
		expect(still.samples).toBe(91);
		expect(still.planes.slice(-9)).toEqual(still.planes.slice(0, 9));
	});
	it("rejects malformed materials before starting a renderer", () => {
		const options = { ...size, animation, values: [] };
		expect(() => cameraShutterGraph({ ...options, stages: [] })).toThrow(
			"Incomplete shutter"
		);
		expect(() =>
			cameraShutterGraph({
				...options,
				stages: Array.from({ length: 7 }, () => Buffer.from("void main(){}")),
			})
		).toThrow("Missing mirrored shutter");
	});
});
