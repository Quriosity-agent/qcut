// @vitest-environment node
import { describe, expect, it } from "vitest";
import { cameraPlaneClock } from "../qcut-independent-effect/layer-camera-plane.js";
import { orbitLens } from "../qcut-independent-effect/layer-orbit.js";
import { spinSource } from "../qcut-independent-effect/layer-kinetic-spin.js";
import { isWhirl, whirlFrame } from "../qcut-independent-effect/layer-whirl.js";

describe("spin tremor camera", () => {
	it("applies the native camera projection including perspective division", () => {
		const { aspect, depth } = orbitLens({ width: 128, height: 72 });
		const matrix = cameraPlaneClock({
			aspect,
			depth,
			view: { pitch: 34, yaw: 35, roll: 58, scale: 3, dx: 0, dy: 0 },
		});
		const terms = [6.4305, 5.7886, -22.992, 2.4787, 1.1853, -2.0988];
		for (const [i, expected] of terms.entries())
			expect(matrix[i] * depth).toBeCloseTo(expected, 3);
	});
	it.each([9 / 16, 1, 16 / 9])("preserves the pivot at aspect %s", (aspect) => {
		const terms = cameraPlaneClock({
			aspect,
			depth: 2,
			view: { pitch: 0, yaw: 0, roll: 0, scale: 1, dx: 0.12, dy: -0.1 },
		});
		for (const [i, x] of [1, 0, 0, 1, 0, 0, 0.12, -0.1].entries())
			expect(terms[i]).toBeCloseTo(x);
	});
	it("samples the five light plates using their animated time", () => {
		expect(isWhirl("spin-tremor")).toBe(true);
		expect(isWhirl("kinetic-spin")).toBe(false);
		expect(
			[0.8356, 0.8694, 0.9034, 0.9375, 0.9718, 1.0063].map((time) =>
				whirlFrame({ time })
			)
		).toEqual([0, 1, 2, 3, 4, 0]);
	});
	it("uses the one-sample path only when both shutter poses are neutral", () => {
		const bytes = Buffer.from("void main() {gl_FragColor=vec4(0.);}");
		expect(spinSource({ bytes })).not.toContain("qExtra==qClock");
		const shader = spinSource({ bytes, identityInput: "inputImageTexture" });
		expect(shader).toContain("qClock==vec4(0.,0.,1.,0.)&&qExtra==qClock");
		expect(shader).toContain("texture(inputImageTexture,vUv)");
	});
});
