// @vitest-environment node
import { describe, expect, it } from "vitest";
import { DENSE_FACES } from "../qcut-independent-effect/face-dense-presets.js";
import {
	denseBytes,
	decodeDense,
} from "../qcut-independent-effect/face-dense-stream.js";
import { lineGeometry } from "../qcut-independent-effect/face-dense-lines.js";
import {
	scanMotion,
	glitchMotion,
} from "../qcut-independent-effect/face-dense-motion.js";
import {
	eyeSurface,
	meshLayout,
} from "../qcut-independent-effect/tint-surface.js";

function sample() {
	const bytes = Buffer.alloc(denseBytes);
	for (let offset = 0; offset < denseBytes; offset += 32)
		bytes.writeFloatLE(1, offset + 12);
	for (const [index, x, y] of [
		[760, -0.25, 0],
		[777, -0.25, 0],
		[27, 0.25, 0],
		[44, 0.25, 0],
		[641, 0, 0.75],
		[642, 0, -0.75],
		[15, -0.5, 0],
		[123, 0.5, 0],
	]) {
		bytes.writeFloatLE(x, index * 32);
		bytes.writeFloatLE(y, index * 32 + 4);
	}
	return bytes;
}

describe("dense face streams", () => {
	it("requires eye surfaces only in the scan profile", () => {
		const [scan, glitch] = DENSE_FACES;
		expect(scan.name).toBe("轮廓扫描");
		expect(scan.eyes).toBeDefined();
		expect(scan.vip).toBe(true);
		expect(scan.images.map((i) => i.width)).toEqual([180, 900]);
		expect(glitch.name).toBe("脸部故障");
		expect(glitch.eyes).toBeUndefined();
		expect(glitch.images.map((i) => i.width)).toEqual([180, 1024, 512, 64]);
	});
	it("separates projected vertices from the optional eye packet", () => {
		const dense = sample();
		const eye = Buffer.alloc(eyeSurface.width * 4 + 4);
		eye.writeFloatLE(1);
		eye.writeFloatLE(72, 4);
		const result = decodeDense({
			bytes: Buffer.concat([dense, eye]),
			eyes: true,
		});
		expect(result?.points).toHaveLength(meshLayout({ eyes: true }).vertices);
		expect(result?.points[0]).toEqual({ x: 72, y: 0 });
		expect(result?.dense.equals(dense)).toBe(true);
		expect(decodeDense({ bytes: dense, eyes: false })?.points).toEqual([]);
	});
	it("distinguishes absence from corruption", () => {
		const empty = Buffer.alloc(denseBytes);
		const eyes = Buffer.alloc(eyeSurface.width * 4 + 4);
		expect(decodeDense({ bytes: empty, eyes: false })).toBeNull();
		expect(
			decodeDense({ bytes: Buffer.concat([empty, eyes]), eyes: true })
		).toBeNull();
		expect(() =>
			decodeDense({ bytes: Buffer.concat([sample(), eyes]), eyes: true })
		).toThrow(/Inconsistent/);
		expect(() =>
			decodeDense({ bytes: sample().subarray(4), eyes: false })
		).toThrow(/size/);
		for (const [offset, value] of [
			[0, Infinity],
			[8, NaN],
			[12, -1],
			[20, 1.5],
			[28, -1],
			[28, 2],
		]) {
			const bytes = sample();
			bytes.writeFloatLE(value, offset);
			expect(() => decodeDense({ bytes, eyes: false })).toThrow(/coordinate/);
		}
	});
	it("expands independent line endpoints without joining consecutive quads", () => {
		const { points, indices } = lineGeometry({
			edges: Uint16Array.of(125, 126, 126, 10),
		});
		expect(points.length).toBe(8 * 16);
		expect(points.readFloatLE(3 * 16)).toBe(125);
		expect(points.readFloatLE(7 * 16 + 4)).toBe(10);
		expect([
			...new Uint16Array(indices.buffer, indices.byteOffset, 12),
		]).toEqual([0, 1, 2, 2, 1, 3, 4, 5, 6, 6, 5, 7]);
		expect(() => lineGeometry({ edges: Uint16Array.of(1) })).toThrow(/line/);
	});
});

const viewport = { width: 480, height: 640 };
describe("face scanning timelines", () => {
	it("follows the four direction bands, clamps to the face and gates eye light", () => {
		const dense = sample();
		const masks = [0, 0.25, 0.5, 0.75].map((direction) =>
			scanMotion({ ...viewport, values: [0.6, 0.5, direction] })
		);
		const starts = masks.map((move) => move({ dense, seconds: 0 }));
		expect(starts[0].outer[1]).toBeCloseTo(0.75);
		expect(starts[1].outer[1]).toBeCloseTo(-0.75);
		expect(starts[2].outer[0]).toBeCloseTo(-0.5);
		expect(starts[3].outer[0]).toBeCloseTo(0.5);
		const frame = masks[0]({ dense, seconds: 0.6 });
		expect(frame.inner[3]).toBeCloseTo(0.075);
		expect(frame.outer[3]).toBeCloseTo(0.225);
		expect(frame.glow).toBe(1);
		expect(masks[0]({ seconds: 0.6 }).glow).toBe(0);
		expect(masks[0]({ dense, seconds: 1.2 })).toEqual(starts[0]);
	});
	it("drives displacements, secondary lines and the end fade from the package frame cycle", () => {
		const dense = sample();
		const motion = glitchMotion({ ...viewport, values: [] });
		const start = motion({ dense, seconds: 0 });
		expect(start.ratio).toBe(1);
		expect(start.lines.slice(16, 24)).toEqual([
			0.2, 0.2, 0.07, 0.75, 1, 0, 0, 0,
		]);
		expect(start.lines[2] - start.lines[0]).toBeCloseTo(479 / 480 / 30);
		const split = motion({ dense, seconds: 0.75 });
		expect(split.lines.slice(20, 24)).toEqual([0, 0.8, 0.3, 0.1]);
		const fade = motion({ dense, seconds: 2.08 });
		expect(fade.lines[20]).toBeCloseTo(0.2);
		expect(motion({ seconds: 2.09 }).lines.every((value) => value === 0)).toBe(
			true
		);
	});
	it("replays the local random sequence after a seek and bounds extreme speeds", () => {
		const dense = sample();
		for (const speed of [0, 0.5, 14 / 15, 1]) {
			const motion = glitchMotion({ ...viewport, values: [0, 0, 0, speed] });
			const replay = () =>
				Array.from(
					{ length: 120 },
					(_, i) => motion({ dense, seconds: i / 30 }).lines
				);
			const first = replay();
			expect(
				first.every((row) => row.length === 32 && row.every(Number.isFinite))
			).toBe(true);
			expect(replay()).toEqual(first);
		}
	});
});
