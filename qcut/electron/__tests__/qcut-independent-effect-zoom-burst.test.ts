// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	burstElapsed,
	burstMotion,
	alignedBurstCanvas,
	zoomBurstGraph,
} from "../qcut-independent-effect/face-zoom-burst.js";
import { FACE_LENSES } from "../qcut-independent-effect/face-lens-presets.js";
import {
	matteOptions,
	requiresBodyCamera,
	requiresBodyPose,
} from "../qcut-independent-effect/vision-capture.js";

const size = { width: 480, height: 640 };
const animation = Buffer.from(`local AE={
 ["ADBE Scale"]={k={{0,200,200,100}},s={}},
 ["ADBE Radial Blur-0001"]={k={{0,50}},s={}}
}`);
const controls = { ...size, animation, values: [0.5, 0.3, 1, 0.5, 0.25] };

describe("tracked zoom and portrait beams", () => {
	it("requests the portrait effect sampling level and facial detail together", () => {
		const profile = FACE_LENSES.find((p) => p.layout === "quick-zoom");
		if (!profile) throw new Error("Missing tracked zoom.");
		expect(requiresBodyCamera({ profile })).toBe(true);
		expect(requiresBodyPose({ profile })).toBe(false);
		expect(profile.requiresMatte).toBe(true);
		expect(matteOptions({ profile })).toEqual({
			backend: "portrait-effect",
			short: 360,
		});
		expect(profile.shaders).toHaveLength(8);
	});
	it("centers on landmark 46 and switches back to the image center on loss", () => {
		const { frame, size: design } = burstMotion(controls);
		const points = Array.from({ length: 106 }, (_, i) =>
			i === 46 ? { x: 144, y: 160 } : { x: 0, y: 0 }
		);
		const a = frame({ seconds: 0.2, sample: { points } });
		expect(a.transform[0]).toBeCloseTo(0.375);
		expect(a.transform[1]).toBeCloseTo(0.65625);
		expect(a.transform[2]).toBeCloseTo(1.6 / 1.62);
		expect(a.transform.slice(3)).toEqual([0.3, 0.75]);
		expect(a.light.slice(0, 2)).toEqual([0.5, 1.5]);
		expect(a.light[4]).toBe(50);
		expect(design).toEqual([1728, 2304]);
		expect(a.blur[0]).toBeCloseTo(648);
		expect(a.blur[1]).toBeCloseTo(1512);
		expect(a.blur[2]).toBeCloseTo(1.1375);
		expect(
			frame({ seconds: 0.22, sample: null }).transform.slice(0, 2)
		).toEqual([0.5, 0.5]);
	});
	it("switches beams off before the closing blur and never restarts", () => {
		const { frame } = burstMotion(controls);
		expect(frame({ seconds: 0.35999, sample: null }).light[0]).toBe(0.5);
		expect(frame({ seconds: 0.36001, sample: null }).light[0]).toBe(0);
		expect(frame({ seconds: 0.45, sample: null }).active).toBe(true);
		expect(frame({ seconds: 5, sample: null }).active).toBe(false);
		expect(burstElapsed({ values: [], seconds: 1 })).toBeLessThan(1);
		expect(
			burstElapsed({ values: [undefined, undefined, 0], seconds: 1 })
		).toBeCloseTo(0.5);
		expect(() =>
			burstMotion({ ...controls, values: [undefined, undefined, 1.01] })
		).toThrow(RangeError);
	});
	it("keeps the mirrored source and final crop on fractional and odd canvases", () => {
		for (const [width, height, expected] of [
			[1080, 1920, true],
			[720, 1280, true],
			[480, 640, true],
			[375, 665, false],
			[234, 416, false],
			[128, 224, false],
		] as const)
			expect(alignedBurstCanvas({ width, height })).toBe(expected);
		const shader = Buffer.from(
			"varying vec2 v_uv;void main(){gl_FragColor=texture2D(u_base, v_uv);}"
		);
		const scene = zoomBurstGraph({
			...controls,
			script: animation,
			shaders: Array.from({ length: 8 }, () => shader),
			width: 234,
			height: 416,
		});
		expect(scene.passes).toHaveLength(9);
		const [first, matte] = scene.passes;
		expect([first.width, first.height]).toEqual([374, 665]);
		expect(first.enabledSlot).toBeUndefined();
		expect(matte.inputs.u_base).toBe(-1);
		expect(matte.source).toContain("vec2(1.,-1.)");
		const tail = scene.passes.at(-1);
		expect(tail?.inputs.qRest).toBe(1);
		expect(tail?.enabledSlot).toBeUndefined();
		const slot = matte.enabledSlot;
		if (slot === undefined) throw new Error("Missing beam window.");
		for (const seconds of [0.25, 1, 0.125]) {
			scene.update({ seconds });
			const timing = scene.timing({ seconds, time: seconds, duration: 3 });
			expect(timing.readFloatLE(slot * 32)).toBe(Number(seconds < 0.5));
		}
	});
});
