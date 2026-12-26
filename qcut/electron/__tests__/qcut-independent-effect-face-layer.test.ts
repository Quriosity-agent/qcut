import { describe, expect, it } from "vitest";
import { lionFrames } from "../qcut-independent-effect/face-lion.js";
import { fanClock } from "../qcut-independent-effect/face-fan.js";
import { faceLayer } from "../qcut-independent-effect/face-layer.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { premultiplyRgba } from "../qcut-independent-effect/layer-alpha.js";
import {
	singleFaceIndices,
	surfacePacket,
	vertexCount,
} from "../qcut-independent-effect/tint-surface.js";

const camera = [1, 0, 0, 0, 1, 0, 0, 0, 1, 2, -1, -16];

describe("Lumi face layers", () => {
	it("keeps the lion and confetti tracks separate at half frames and loop boundaries", () => {
		const track = ({ end }: { end: number }) =>
			`{{{0.166666667,0.166666667,0.833333333,0.833333333},{0,${end}},{{0},{${end}}},{6417},{1}}}`;
		const animation = Buffer.from(`local ae_keyframes = {
 ["LumiAnimSeqFace_78-effect0#seqTime#number"]=${track({ end: 3 + 1 / 30 })},
 ["LumiAnimSeqLoadAndCrop_307-effect0#seqTime#number"]=${track({ end: 3 })},
 }`);
		const sample = lionFrames({ animation, speed: 0.33333333333333 });
		expect(sample({ seconds: 2 / 24 })).toEqual([3, 2]);
		expect(sample({ seconds: 3 })).toEqual([90, 90]);
		expect(sample({ seconds: 3 + 1 / 24 })).toEqual([1, 1]);
		expect(lionFrames({ animation, speed: 1 })({ seconds: 1.5 })).toEqual([
			0, 0,
		]);
	});
	it("rotates the matte around the previous head and keeps that pivot while lost", () => {
		const advance = fanClock();
		const frame = { angle: Math.PI, aspect: 9 / 16 };
		const cold = advance({ ...frame, camera });
		expect(cold[4]).toBeCloseTo(3.918872, 5);
		expect(cold[5]).toBeCloseTo(10.379022, 5);
		const next = advance(frame);
		expect(next[4]).toBeCloseTo(0.5, 6);
		expect(next[5]).toBeCloseTo(-0.25, 6);
		expect(advance(frame)).toEqual(next);
		expect(fanClock()(frame)).toEqual(cold);
	});
	it("repeats only the active index draws when a material has one index buffer", () => {
		const tag = Buffer.from("5f2c286b16000000", "hex");
		expect(singleFaceIndices({ bytes: tag })).toBe(true);
		expect(singleFaceIndices({ bytes: Buffer.concat([tag, tag]) })).toBe(false);
		expect(singleFaceIndices({ bytes: Buffer.alloc(12) })).toBe(false);
		const sample = {
			points: Array.from({ length: 2 * vertexCount }, (_, i) => ({
				x: i + 1,
				y: -i,
			})),
		};
		const packed = surfacePacket({ sample, crowd: true, repeatFirst: true });
		const stride = vertexCount * 8;
		expect(packed.subarray(0, stride)).toEqual(
			packed.subarray(stride, 2 * stride)
		);
		expect(packed.subarray(2 * stride).every((value) => value === 0)).toBe(
			true
		);
		expect(surfacePacket({ sample, crowd: true }).readFloatLE(stride)).toBe(
			vertexCount + 1
		);
	});
	it("projects a fresh position or clears the whole quad when the face disappears", () => {
		const size = { width: 360, height: 640 },
			graph = layerGraph(size);
		let visible = true;
		faceLayer({
			...size,
			graph,
			current: () => (visible ? { points: [], camera } : null),
			vertex: Buffer.from(
				"uniform mat4 u_MVP;void main(){gl_Position=u_MVP*vec4(1.);}"
			),
			fragment: Buffer.from("void main(){gl_FragColor=vec4(1.);}"),
			texture: -3,
			size: [800, 800],
			scale: 1,
			offset: [0, -1, 1],
			rotateWithFace: false,
		});
		const frame = { seconds: 0, time: 0, duration: 3 };
		const data = () => graph.timing(frame);
		const active = data();
		expect(active.readFloatLE(active.length - 4)).toBe(15);
		expect(active.readFloatLE(active.length - 12)).toBeCloseTo(-4);
		visible = false;
		const blank = data();
		expect(blank.readFloatLE(blank.length - 16)).toBe(2);
		expect(blank.readFloatLE(blank.length - 4)).toBe(1);
	});
	it("preserves opaque pixels and uses the package's alpha rounding", () => {
		const bytes = Buffer.from([253, 64, 2, 128, 1, 2, 3, 255, 20, 10, 1, 0]);
		const result = (rounding: "nearest" | "floor" | "byte") => {
			const image = Buffer.from(bytes);
			premultiplyRgba({ pixels: [image], rounding });
			return Array.from(image);
		};
		expect(result("byte")).toEqual([127, 32, 1, 128, 1, 2, 3, 255, 0, 0, 0, 0]);
		expect(result("nearest")[0]).toBe(127);
		expect(result("floor")[0]).toBe(126);
	});
});
