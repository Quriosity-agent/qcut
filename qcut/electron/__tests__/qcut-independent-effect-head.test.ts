import { describe, expect, it } from "vitest";
import {
	CAMERA_BYTES,
	LANDMARK_BYTES,
} from "../qcut-independent-effect/effect-landmarks.js";
import {
	decodeHead,
	headPacketBytes,
	headSize,
} from "../qcut-independent-effect/effect-head.js";
import {
	headTexture,
	enlargedHead,
} from "../qcut-independent-effect/head-layer.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";

function trackedFrame() {
	const bytes = Buffer.alloc(headPacketBytes);
	bytes.writeFloatLE(1);
	bytes.writeFloatLE(320, 33 * 4);
	bytes.writeFloatLE(768, 34 * 4);
	bytes.writeFloatLE(1, LANDMARK_BYTES);
	bytes.writeFloatLE(0.25, CAMERA_BYTES);
	bytes.writeFloatLE(-0.125, CAMERA_BYTES + 4);
	bytes.writeFloatLE(10, CAMERA_BYTES + 8);
	bytes.writeFloatLE(0.125, CAMERA_BYTES + 12);
	bytes.writeFloatLE(0.25, CAMERA_BYTES + 16);
	bytes.writeFloatLE(-15, CAMERA_BYTES + 20);
	bytes[CAMERA_BYTES + 24] = 198;
	bytes[bytes.length - 1] = 92;
	return bytes;
}
const canvas = { width: 640, height: 1024 };
describe("tracked head compositor", () => {
	it("separates camera, affine and alpha planes in the binary stream", () => {
		const sample = decodeHead({ bytes: trackedFrame() });
		expect(sample?.camera?.[0]).toBe(1);
		expect(sample?.points[16]).toEqual({ x: 320, y: 768 });
		const { rgba, matrix } = headTexture({ ...canvas, sample });
		expect(matrix).toEqual([160, -128, 10, 80, 256, -15].map((v) => v / 128));
		expect(rgba.length).toBe(headSize * headSize * 4);
		expect(rgba[0]).toBe(198);
		expect(rgba.at(-4)).toBe(92);
	});
	it("clears the previous matte and pivot on loss", () => {
		const textures = [{ width: 1, height: 1, stream: false }];
		const graph = layerGraph(canvas);
		const head = enlargedHead({
			...canvas,
			textures,
			graph,
			settings: { scale: 1.5, feather: 0.1, spriteScale: 1.5 },
		});
		head.prepare({ sample: decodeHead({ bytes: trackedFrame() }) });
		expect(head.clock()).toEqual([0.5, 0.25]);
		expect(graph.passes[0].inputs.mask).toBe(-2);
		const blank = decodeHead({ bytes: Buffer.alloc(headPacketBytes) });
		expect(blank).toBeNull();
		const [, rgba] = head.prepare({ sample: blank });
		expect(rgba.every((value) => value === 0)).toBe(true);
		expect(head.clock()).toEqual([0.5, 0.5]);
	});
	it("rejects truncated, untracked or singular packets", () => {
		const bytes = trackedFrame();
		expect(() => decodeHead({ bytes: bytes.subarray(1) })).toThrow(/size/);
		bytes.fill(0, 0, CAMERA_BYTES);
		expect(() => decodeHead({ bytes })).toThrow(/without a face/);
		for (const value of [0, Infinity, NaN]) {
			const broken = trackedFrame();
			broken.fill(0, CAMERA_BYTES, CAMERA_BYTES + 24);
			broken.writeFloatLE(value, CAMERA_BYTES);
			expect(() => decodeHead({ bytes: broken })).toThrow(/transform/);
		}
	});
});
