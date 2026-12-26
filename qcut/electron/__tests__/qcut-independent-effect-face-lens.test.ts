// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	featureGraph,
	featureLocations,
} from "../qcut-independent-effect/face-features.js";
import { headLensFrame } from "../qcut-independent-effect/face-lens.js";
import type { FacePropSample } from "../qcut-independent-effect/face-prop-transform.js";
import { FACE_LENSES } from "../qcut-independent-effect/face-lens-presets.js";
import {
	requiresBodyCamera,
	requiresBodyPose,
} from "../qcut-independent-effect/vision-capture.js";

const width = 400,
	height = 800;
function subject({ yaw = 0, x = 100 } = {}): FacePropSample {
	const points = Array.from({ length: 106 }, (_, i) => ({
		x: x + i,
		y: 600 - i,
	}));
	points[43] = { x, y: 200 };
	points[16] = { x, y: 360 };
	points[44] = { x, y: 240 };
	points[52] = { x: x - 40, y: 260 };
	points[61] = { x: x + 60, y: 280 };
	return { points, yaw };
}
describe("landmark-driven lenses", () => {
	it("uses face tracking without requiring body pose or a cutout", () => {
		const layouts = FACE_LENSES.filter((p) =>
			["features", "enlarge"].includes(p.layout)
		);
		expect(layouts).toHaveLength(2);
		for (const profile of layouts) {
			expect(requiresBodyCamera({ profile })).toBe(true);
			expect(requiresBodyPose({ profile })).toBe(false);
			expect(profile.requiresMatte).toBe(false);
		}
	});
	it("extrapolates both yaw directions and preserves the authored timing gate", () => {
		const options = { width, height, speed: 0.33, range: 0.5, seconds: 0.25 };
		const frame = headLensFrame({
			...options,
			sample: subject({ yaw: -0.75 }),
		});
		expect(frame[0]).toBeCloseTo(0.1);
		expect(frame[1]).toBeCloseTo(0.6625);
		expect(frame[2]).toBeCloseTo(0.6);
		expect(frame[3]).toBeCloseTo(0.7578791, 6);
		const right = headLensFrame({
			...options,
			range: 0,
			sample: subject({ yaw: 0.5 }),
		});
		expect(right.slice(0, 3)).toEqual([0.4, 0.65, 0.4]);
		expect(
			headLensFrame({ ...options, sample: subject(), seconds: 0 })[3]
		).toBeLessThan(0.02);
		expect(headLensFrame({ ...options, sample: null })).toEqual([0, 0, 0, 0]);
	});
	it("packs the two landmark banks without interchanging axes or coordinates", () => {
		const sample = subject();
		const locations = featureLocations({ sample, width, height });
		expect(locations).toHaveLength(72);
		for (const [slot, index] of [
			[0, 2],
			[14, 30],
			[23, 87],
			[24, 98],
			[25, 102],
			[35, 83],
		]) {
			expect(locations[2 * slot]).toBeCloseTo(sample.points[index].x / width);
			expect(locations[2 * slot + 1]).toBeCloseTo(
				1 - sample.points[index].y / height
			);
		}
	});
	it("clears both sets of vector uniforms after a pair leaves the frame", () => {
		const shader = Buffer.from(
			"uniform float faceCount; uniform vec2 location35; void main(){}"
		);
		let sample: FacePropSample | null = {
			...subject(),
			secondary: subject({ x: 250 }),
		};
		const graph = featureGraph({
			width,
			height,
			shaders: [shader, shader, shader],
			readFace: () => sample,
		});
		expect(graph.passes[0].source).toContain("featurePairs[17].zw");
		expect(graph.passes[1].inputs.inputImageTexture).toBe(1);
		expect(graph.passes[2].inputs.u_src).toBe(2);
		const getFrame = () => {
			graph.update();
			return graph.timing({ seconds: 0, duration: 1, time: 0 });
		};
		const data = getFrame();
		expect(data.readFloatLE(32)).toBe(2);
		const vectors = 32 * graph.clockSlots;
		expect(data.readFloatLE(vectors)).toBeCloseTo(102 / width);
		expect(data.readFloatLE(vectors + 288)).toBeCloseTo(252 / width);
		sample = subject();
		expect(
			getFrame()
				.subarray(vectors + 288)
				.every((v) => v === 0)
		).toBe(true);
		sample = null;
		expect(getFrame().every((v) => v === 0)).toBe(true);
	});
});
