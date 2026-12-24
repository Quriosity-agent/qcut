// @vitest-environment node
import {
	layerCycle,
	layerElapsed,
} from "../qcut-independent-effect/layer-session.js";
import { compositionTime } from "../qcut-independent-effect/plate.js";
import { trackValue } from "../qcut-independent-effect/layer-keys.js";
import { describe, expect, it } from "vitest";
import {
	cylinder,
	cylinderMaterial,
	tunnelLens,
	tunnelMatrix,
} from "../qcut-independent-effect/layer-tunnel.js";

describe("tiled cylinder", () => {
	it("keeps the same endpoint position with distinct seam texture coordinates", () => {
		const { points, indices } = cylinder();
		expect(points.length).toBe(76 * 76 * 16);
		expect(indices.length).toBe(75 * 75 * 6 * 2);
		expect(points.readFloatLE(0)).toBe(points.readFloatLE(75 * 16));
		expect(points.readFloatLE(8)).toBeCloseTo(
			points.readFloatLE(75 * 16 + 8),
			8
		);
		expect(points.readFloatLE(12)).toBe(0);
		expect(points.readFloatLE(75 * 16 + 12)).toBe(1);
		expect(indices.readUInt16LE(indices.length - 2)).toBe(76 * 76 - 1);
		expect(
			Array.from({ length: 6 }, (_, index) => indices.readUInt16LE(index * 2))
		).toEqual([0, 76, 1, 1, 76, 77]);
	});
	it.each([
		[1920, 1080, -4.51068],
		[1080, 1920, -3.00231],
		[720, 720, -3.00231],
	])("matches the camera offset at %i by %i", (width, height, offset) => {
		const lens = tunnelLens({ width, height });
		const front = tunnelMatrix({ ...lens, angle: 0 });
		const side = tunnelMatrix({ ...lens, angle: 90 });
		expect(front).toHaveLength(12);
		expect(front[7]).toBeCloseTo(offset, 4);
		expect(front[11]).toBeCloseTo(9.1);
		expect(side[2]).toBeCloseTo(front[0], 5);
		expect(side[9]).toBeCloseTo(front[9], 5);
		expect(front[6]).toBeCloseTo(-side[4], 5);
	});
	it("keeps mask sampling separate from the repeating film and premultiplies its edge", () => {
		const bytes = Buffer.from(
			"uniform float yyy; uniform sampler2D u_mask; varying vec2 v_uv; void main(){gl_FragColor=texture2D(u_mask, v_uv);}"
		);
		const source = cylinderMaterial({ bytes });
		expect(source).toContain("vec2(vUv.x,1.-vUv.y)");
		expect(source).toContain("pixel.rgb*=pixel.a");
		expect(() =>
			cylinderMaterial({ bytes: Buffer.from("void main(){}") })
		).toThrow(/tunnel/);
	});
});

it.each([
	[1987, 1, -1.4006617],
	[2707, 1, -1.4006617],
	[3165, 2, -1.4804783],
])("keeps the native Bezier interval after repeated 30-second loops at frame %i", (frame, speed, expected) => {
	const cycle = layerCycle({ kind: "stitched-tunnel" });
	const elapsed = layerElapsed({ seconds: frame / 24, speed });
	const time = compositionTime({ elapsed, cycle, speed });
	const shift = trackValue({
		time,
		keys: [
			{
				start: 0,
				end: 30,
				from: 540,
				to: -2160,
				curve: [0.166667, 0.166667, 0.833333, 0.833333],
			},
		],
	});
	expect(shift / 1080).toBeCloseTo(expected, 6);
});
