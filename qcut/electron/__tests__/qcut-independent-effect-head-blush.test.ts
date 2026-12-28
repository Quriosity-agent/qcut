// @vitest-environment node
import { describe, it, expect } from "vitest";
import {
	blushPacketBytes,
	decodeBlush,
} from "../qcut-independent-effect/blush-stream.js";
import {
	CAMERA_BYTES,
	LANDMARK_BYTES,
} from "../qcut-independent-effect/effect-landmarks.js";
import { blushGraph } from "../qcut-independent-effect/head-blush.js";
import { meshLayout } from "../qcut-independent-effect/tint-surface.js";

const offset = meshLayout({ crowd: true }).packetBytes;
function pair() {
	const bytes = Buffer.alloc(blushPacketBytes);
	bytes.writeFloatLE(2);
	bytes.writeFloatLE(45, 4);
	bytes.writeFloatLE(80, 4 + 248 * 8);
	bytes.writeFloatLE(1, offset);
	bytes.writeFloatLE(120, offset + 33 * 4);
	bytes.writeFloatLE(400, offset + 34 * 4);
	bytes.writeFloatLE(0.25, offset + CAMERA_BYTES);
	bytes.writeFloatLE(0.25, offset + CAMERA_BYTES + 16);
	bytes[offset + CAMERA_BYTES + 24] = 77;
	return bytes;
}
const shader = Buffer.from(
	"varying vec2 v_uv; void main(){gl_FragColor=vec4(v_uv,0.,1.);}"
);
const assets = {
	geometry: {
		points: Buffer.alloc(3 * 16),
		indices: Buffer.from([0, 0, 1, 0, 2, 0]),
	},
	repeatFirst: false,
	image: Buffer.alloc(4),
	uv: shader,
	mask: shader,
	fill: shader,
	x: shader,
	y: shader,
	blend: shader,
};
const canvas = { width: 480, height: 640 };
describe("multi-face paint and primary head mask", () => {
	it("separates both surface slots from the primary chin and head alpha", () => {
		const sample = decodeBlush({ bytes: pair() });
		expect(sample?.points).toHaveLength(496);
		expect(sample?.points[0].x).toBe(45);
		expect(sample?.points[248].x).toBe(80);
		expect(sample?.landmarks[16]).toEqual({ x: 120, y: 400 });
		expect(sample?.head.alpha[0]).toBe(77);
	});
	it("rejects partial streams and inconsistent face or pose presence", () => {
		expect(decodeBlush({ bytes: Buffer.alloc(blushPacketBytes) })).toBeNull();
		expect(() => decodeBlush({ bytes: pair().subarray(1) })).toThrow(/size/);
		for (const bytes of [pair().fill(0, 0, offset), pair().fill(0, offset)]) {
			expect(() => decodeBlush({ bytes })).toThrow(/Inconsistent/);
		}
		const pose = pair();
		pose.writeFloatLE(1, offset + LANDMARK_BYTES);
		expect(() => decodeBlush({ bytes: pose })).toThrow(/Inconsistent/);
	});
	it("uses the blended red layer for both the cutout and the underlying frame", () => {
		const { graph, prepare } = blushGraph({ ...canvas, assets, values: [] });
		const passes = graph.passes;
		expect(passes.at(-2)?.inputs.original).toBe(passes.length - 2);
		expect(passes.at(-1)?.inputs.original).toBe(passes.length - 2);
		const packets = prepare({
			seconds: 0,
			duration: 3,
			sample: decodeBlush({ bytes: pair() }),
		});
		expect(packets[2].length).toBe(offset - 4);
		expect(packets[4][0]).toBe(77);
		const cleared = prepare({ seconds: 0.1, duration: 3, sample: null });
		expect(cleared[2].some(Boolean)).toBe(false);
		expect(cleared[4].some(Boolean)).toBe(false);
	});
	it("keeps the enlargement when the paint is off and rejects invalid controls", () => {
		for (const values of [
			[0, 1],
			[1, 0],
		]) {
			const { graph } = blushGraph({ ...canvas, assets, values });
			expect(graph.passes).toHaveLength(2);
			expect(graph.passes[1].inputs.original).toBe(0);
		}
		expect(() =>
			blushGraph({ ...canvas, assets, values: [Number.NaN] })
		).toThrow(RangeError);
	});
});
