// @vitest-environment node
import { describe, expect, it } from "vitest";
import { adjustCameraGlow } from "../qcut-independent-effect/camera-adjust-glow.js";
import { cameraLens } from "../qcut-independent-effect/camera-lens.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import {
	shiftWindow,
	shiftMotion,
} from "../qcut-independent-effect/portrait-shift.js";
import {
	kineticZoomGraph,
	kineticZoomMotion,
	isZoomCamera,
} from "../qcut-independent-effect/seek-zoom-camera.js";

const size = { width: 480, height: 640 };
const frame = { time: 0, seconds: 0.25, duration: 3 };
const shader = Buffer.from("void main(){gl_FragColor=vec4(1.);}");
const animation = Buffer.from(`local AE={
 Position_y={k={{0,612}},s={}},
 Scale={k={{0,150}},s={}},
 Light={k={{0,0.2}},s={}},
 Blur={k={{0,13}},s={}}
}`);

describe("camera zoom passes", () => {
	it("maps the zoom center in the design space and fades before speed remapping", () => {
		const motion = kineticZoomMotion({
			...size,
			animation,
			values: [0.5, 0.5, 0.5, 1],
		});
		const live = motion(frame);
		expect(live.transform).toEqual([1 / 1.5, 0.05]);
		expect(live.light).toBe(0.2);
		expect(live.aperture).toBe(1);
		const fading = motion({ ...frame, seconds: 2.85 });
		expect(fading.transform[0]).toBeCloseTo(0.8, 7);
		expect(fading.aperture).toBeCloseTo(0.5, 7);
		expect(fading.light).toBeCloseTo(0.1, 7);
		expect(motion({ ...frame, seconds: 3 })).toEqual({
			transform: [1, 0],
			light: 0,
			aperture: 0,
		});
		expect(motion(frame)).toEqual(live);
	});
	it("separates zoom, light and focus and preserves omitted controls", () => {
		const disabled = kineticZoomMotion({
			...size,
			animation,
			values: [0, undefined, 0],
		})(frame);
		expect(disabled).toEqual({ transform: [1, 0], light: 0.2, aperture: 0 });
		expect(isZoomCamera("kinetic-lens-zoom")).toBe(true);
		expect(isZoomCamera("lens-repeat")).toBe(false);
		expect(() =>
			kineticZoomGraph({ ...size, animation, values: [], stages: [shader] })
		).toThrow("Invalid zoom materials");
	});
	it("keeps the repeat camera's intermediate size and final two blur directions", () => {
		const graph = layerGraph(size);
		const config = {
			graph,
			input: 0,
			lens: shader,
			horizontal: shader,
			vertical: shader,
			size: 0.6,
			brightness: 3.88,
			strength: 0.208,
			clock: () => [0.4],
		};
		const intermediate = { width: 720, height: 1280 };
		expect(cameraLens({ ...config, screen: [1080, 1440], intermediate })).toBe(
			5
		);
		expect(graph.passes.map((p) => p.uniforms.u_Angle)).toEqual([
			0, 60, -60, 0, 90,
		]);
		expect(graph.passes.map((p) => p.width ?? 480)).toEqual([
			720, 480, 720, 480, 720,
		]);
		expect(graph.passes[0].uniforms.u_ScreenSize).toEqual([1080, 1440]);
		expect(graph.passes[4].uniforms.u_ScreenSize).toEqual([1080, 1440, 0, 0]);
		expect(() => cameraLens({ ...config, screen: [480, 640, 1] })).toThrow(
			"Invalid camera screen"
		);
		const full = layerGraph(size);
		cameraLens({ ...config, graph: full, screen: [480, 640, 1, 1] });
		expect(
			full.passes.every((p) => p.uniforms.u_ScreenParams !== undefined)
		).toBe(true);
	});
	it("truncates intermediate glow extents without scaling the final plate", () => {
		for (const [radius, width, height] of [
			[50.9, 260, 346],
			[100, 47, 63],
		]) {
			const graph = layerGraph(size);
			const output = { width: 720, height: 1280 };
			adjustCameraGlow({
				...size,
				graph,
				output,
				layer: 0,
				radius,
				materials: Array.from({ length: 4 }, () => shader),
				threshold: () => 0.4,
				brightness: () => 1,
				highlight: [1, 1, 1],
			});
			expect(graph.passes.slice(0, 3).map((p) => [p.width, p.height])).toEqual(
				Array.from({ length: 3 }, () => [width, height])
			);
			expect(graph.passes[3]).toMatchObject(output);
		}
	});
	it("gates each of the six shifted portraits on its own half-open interval", () => {
		for (let n = 0; n < 6; n++) {
			const start = 6 + n * 14;
			expect(shiftWindow({ seconds: (start - 0.01) / 30 })).toBe(-1);
			expect(shiftWindow({ seconds: start / 30 })).toBe(n);
			expect(shiftWindow({ seconds: (start + 6.99) / 30 })).toBe(n);
			expect(shiftWindow({ seconds: (start + 7) / 30 })).toBe(-1);
		}
		expect(shiftWindow({ seconds: 90 / 30 })).toBe(-1);
		expect(() => shiftMotion({ ...size, values: [], animation })).toThrow();
	});
});
