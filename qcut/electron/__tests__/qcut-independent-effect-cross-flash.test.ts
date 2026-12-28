import { describe, expect, it } from "vitest";
import {
	crossFlashClock,
	faceCrossFlash,
} from "../qcut-independent-effect/face-cross-flash.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { lightingRayAxis } from "../qcut-independent-effect/lighting-rays.js";

const scripts = [
	Buffer.from(`data.ae_attribute={
["ADBE_Position"]={{{0,0,1,1},{0,90},{{360,640},{720,640}}}},
["ADBE_Glow_Brightness"]={{{0,0,1,1},{0,90},{{0},{10}}}},
["ADBE_Motion_Blur_Amount"]={{{0,0,1,1},{0,90},{{40},{40}}}},
["ADBE_Motion_Blur_Angle"]={{{0,0,1,1},{0,45},{{10},{50}}},{{0,0,1,1},{45,90},{{50},{90}}}}}`),
	Buffer.from(
		'data.ae_attribute={["ADBE_Glow_Brightness"]={{{0,0,1,1},{1,90},{{0},{10}}}}}'
	),
	Buffer.alloc(0),
	Buffer.alloc(0),
];
const controls = [0.33, 0.33, 0.33, 0.33];
describe("cross flash", () => {
	it("holds shutter angle, scales the second blur and interpolates position", () => {
		const at = crossFlashClock({ scripts, controls });
		expect(at({ seconds: 0.75, duration: 2 })).toMatchObject({
			angle: 80,
			radius: 16,
			extra: 5,
			x: expect.closeTo(0.14025, 3),
			highlight: expect.closeTo(0.25, 3),
			spread: expect.closeTo(0.473726, 5),
		});
		expect(at({ seconds: 1.5, duration: 2 }).angle).toBe(40);
	});
	it("loops the camera while fading the stars on overall effect time", () => {
		const at = crossFlashClock({ scripts, controls });
		const a = at({ seconds: 0.75, duration: 6 });
		const b = at({ seconds: 3.75, duration: 6 });
		expect(a.x).toBe(b.x);
		expect(b.opacity).toBeCloseTo(0.375);
		expect(() => crossFlashClock({ scripts: [], controls })).toThrow(
			/Incomplete/
		);
	});
	it("feeds each ray axis from the same highlight plane", () => {
		const size = { width: 480, height: 640 };
		const graph = layerGraph(size);
		const shaders = Array.from({ length: 16 }, () =>
			Buffer.from("void main(){}")
		);
		const result = faceCrossFlash({
			...size,
			graph,
			scripts,
			shaders,
			controls,
			coverage: 0,
		});
		const horizontal = graph.passes[result - 14],
			vertical = graph.passes[result - 7];
		expect(horizontal.inputs.inputImageTexture).toBe(
			vertical.inputs.inputImageTexture
		);
		expect(graph.passes[result - 1].inputs.oriInputTex).toBe(result - 7);
	});
	it("retains all six prefixed ray inputs for the starlight shader", () => {
		const graph = layerGraph({ width: 4, height: 4 });
		const inputs = lightingRayAxis({
			width: 4,
			height: 4,
			graph,
			flare: 0,
			bytes: Buffer.from("void main(){}"),
			prefix: "u_",
			spread: () => 1,
		});
		expect(inputs.u_inputTex5).toBe(6);
		expect(graph.passes[5]).toMatchObject({
			width: 1,
			height: 1,
			inputs: { u_inputImageTexture: 5 },
			uniforms: { u_blurRadius: 64, u_blurIns: 2 },
		});
	});
});
