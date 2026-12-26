import { describe, it, expect } from "vitest";
import { faceWarpLayer } from "../qcut-independent-effect/face-warp.js";
import type { WarpTemplate } from "../qcut-independent-effect/warp-asset.js";
import {
	createWarpMesh,
	warpSurface,
	warpAxis,
	packWarp,
	MESH_WIDTH,
} from "../qcut-independent-effect/warp-grid.js";
import { warpSupport } from "../qcut-independent-effect/warp-support.js";
import { backgroundWarp } from "../qcut-independent-effect/warp-background.js";
import { gridPoints } from "../qcut-independent-effect/warp-map.js";

const size = { width: 300, height: 300 };
function fixture() {
	const points = Array.from({ length: 106 }, () => ({ x: 150, y: 150 }));
	for (let i = 0; i <= 32; i++) {
		const angle = (i * Math.PI) / 32;
		points[i] = {
			x: 150 - 70 * Math.cos(angle),
			y: 140 + 70 * Math.sin(angle),
		};
	}
	points[66] = { x: 125, y: 120 };
	points[69] = { x: 175, y: 120 };
	points[37] = { x: 140, y: 112 };
	points[38] = { x: 160, y: 112 };
	const sample = { points };
	const face = warpSupport({ ...size, sample });
	if (!face) throw new Error("Missing face");
	const field = {
		offsets: Float32Array.of(5, 0, 5, 0, 5, 0, 5, 0),
		cells: Uint8Array.of(1, 0, 0, 0),
		triangles: Uint16Array.of(0, 32, 16, 0, 108, 32),
	};
	const template: WarpTemplate = {
		x: Float32Array.of(0, 300),
		y: Float32Array.of(0, 300),
		reference: face.ref,
		organ: field,
		boundary: { ...field, cells: new Uint8Array(4) },
	};
	return { template, sample };
}

function vertexData({ buffer }: { buffer: Buffer | null }) {
	if (!buffer) throw new Error("Missing mesh");
	expect(buffer.byteLength).toBe(MESH_WIDTH ** 2 * 16);
	const data = new Float32Array(
		buffer.buffer,
		buffer.byteOffset,
		buffer.byteLength / 4
	);
	expect(data.every(Number.isFinite)).toBe(true);
	return data;
}

describe("adaptive face mesh", () => {
	it.each([
		[0, 300, 61],
		[20, 300, 71],
		[0, 220, 71],
		[20, 220, 81],
	])("drops only collapsed strips in [%i,%i]", (lo, hi, count) => {
		const axis = warpAxis({ lo, hi, length: 300 });
		expect(axis).toHaveLength(count);
		expect(axis[0]).toBe(0);
		expect(axis[axis.length - 1]).toBe(300);
		expect(axis.every((v, i) => !i || axis[i - 1] < v)).toBe(true);
		expect(axis.includes(lo) && axis.includes(hi)).toBe(true);
	});

	it("uses the same diagonal as the image sampler and repeats clipped texture edges", () => {
		const { points, indices } = warpSurface();
		expect(points.length).toBe(MESH_WIDTH ** 2 * 16);
		const ids = new Uint16Array(
			indices.buffer,
			indices.byteOffset,
			indices.byteLength / 2
		);
		expect(ids).toHaveLength((MESH_WIDTH - 1) ** 2 * 6);
		expect([...ids.slice(0, 6)]).toEqual([
			0,
			MESH_WIDTH + 1,
			MESH_WIDTH,
			0,
			1,
			MESH_WIDTH + 1,
		]);
		expect(ids.every((i) => i < MESH_WIDTH ** 2)).toBe(true);
		const uv = Float32Array.of(0, 0, 300, 0, 0, 300, 300, 300);
		const xy = Float32Array.of(30, 30, 270, 30, 30, 270, 270, 270);
		const buffer = packWarp({ ...size, columns: 2, xy, uv });
		const d = vertexData({ buffer });
		expect([...d.slice(0, 4)]).toEqual([-1, 1, 0, 1]);
		expect(d[4 * (MESH_WIDTH + 1)]).toBeCloseTo(-0.8);
		expect([...d.slice(-4)]).toEqual([1, -1, 1, 0]);
	});

	it("keeps a single background owner when the detector publishes faces in the opposite order", () => {
		const { template, sample } = fixture();
		const a = { ...sample, trackId: 0 },
			b = {
				trackId: 1,
				points: sample.points.map(({ x, y }) => ({ x: x + 17, y })),
			};
		const open = () => faceWarpLayer({ ...size, template, tracked: true });
		const left = open(),
			right = open();
		const pair = { sample: { ...a, secondary: b }, strength: 1 };
		const reverse = { sample: { ...b, secondary: a }, strength: 1 };
		expect(left.texture.height).toBe(2 * MESH_WIDTH);
		expect(() => left.next({ ...pair, sample })).toThrow(/subject/);
		expect(() =>
			left.next({ ...pair, sample: { ...a, secondary: a } })
		).toThrow(/subject/);
		for (let i = 0; i < 6; i++) {
			expect(left.next(pair).equals(right.next(i % 2 ? reverse : pair))).toBe(
				true
			);
		}
		const primary = { sample: b, strength: 1 };
		const direct = left.next(primary);
		const fresh = open().next(primary);
		expect(direct.equals(fresh)).toBe(false);
		expect(direct.equals(right.next(primary))).toBe(true);
		const half = fresh.length / 2;
		expect(direct.subarray(half).every((v) => !v)).toBe(true);
		for (let i = 0; i < 4; i++) left.next({ sample: null, strength: 1 });
		expect(left.fading()).toBe(false);
	});
	it("moves stabilization to the eligible face before releasing the previous subject", () => {
		const { template, sample } = fixture();
		const a = { ...sample, trackId: 0 },
			b = { ...sample, trackId: 1 };
		const visible = faceWarpLayer({ ...size, template, tracked: true });
		const paired = faceWarpLayer({ ...size, template, tracked: true });
		for (let i = 0; i < 5; i++) {
			visible.next({ sample: a, strength: 1 });
			paired.next({ sample: a, strength: 1 });
		}
		const oblique = { ...a, yaw: 1.01, secondary: b };
		const expected = visible.next({ sample: b, strength: 1 });
		const actual = paired.next({ sample: oblique, strength: 1 });
		expect(actual.equals(expected)).toBe(true);
		expect(
			paired
				.next({ sample: b, strength: 1 })
				.equals(visible.next({ sample: b, strength: 1 }))
		).toBe(true);
	});
	it("releases the full displacement over four missed poses without compounding it", () => {
		const { template, sample } = fixture();
		const mesh = createWarpMesh({ ...size, template });
		const lost = { sample: null, strength: 1 };
		expect(mesh.next(lost)).toBeNull();
		const prev = mesh.next({ sample, strength: 1 });
		if (!prev) throw new Error("Expected first active mesh.");
		const baseline = vertexData({ buffer: prev });
		const offset = 4 * (41 * MESH_WIDTH + 41);
		const rest = baseline[offset + 2] * 2 - 1;
		const shift = baseline[offset] - rest;
		expect(shift).toBeGreaterThan(0.02);
		for (const amount of [1, 0.75, 0.5, 0.25]) {
			expect(mesh.fading()).toBe(true);
			const data = vertexData({ buffer: mesh.next(lost) });
			expect(data[offset] - rest).toBeCloseTo(shift * amount, 6);
			expect(data[offset + 2]).toBe(baseline[offset + 2]);
		}
		expect(mesh.fading()).toBe(false);
		expect(mesh.next(lost)).toBeNull();
		expect(mesh.next({ sample, strength: 1 })?.equals(prev)).toBe(true);
		expect(mesh.next({ sample, strength: 0 })).toBeNull();
		expect(mesh.next(lost)).toBeNull();
	});

	it("accepts profile views up to the authored compression yaw limit and cuts immediately on loss", () => {
		const { template, sample } = fixture();
		const mesh = createWarpMesh({ ...size, template, compact: true });
		vertexData({ buffer: mesh.next({ sample, strength: 0.5 }) });
		expect(mesh.fading()).toBe(false);
		expect(mesh.next({ sample: null, strength: 0.5 })).toBeNull();
		vertexData({
			buffer: mesh.next({ sample: { ...sample, yaw: -1.01 }, strength: 1 }),
		});
		vertexData({
			buffer: mesh.next({ sample: { ...sample, yaw: 2 }, strength: 1 }),
		});
		expect(
			createWarpMesh({ ...size, template }).next({
				sample: { ...sample, yaw: 1.01 },
				strength: 1,
			})
		).toBeNull();
		expect(
			mesh.next({ sample: { ...sample, yaw: -2.01 }, strength: 1 })
		).toBeNull();
		for (const strength of [NaN, Infinity, -0.001, 1.01]) {
			expect(() => mesh.next({ sample, strength })).toThrow(RangeError);
		}
	});

	it("keeps columns protected below the canvas but releases columns above it", () => {
		const { template } = fixture();
		const axis = Float32Array.from({ length: 31 }, (_, i) => i * 10);
		const grid = gridPoints({ x: axis, y: axis });
		function displace({ offset }: { offset: number }) {
			const history = backgroundWarp(size);
			const support = template.reference.map((value, i) =>
				i % 2 ? value + offset : value
			);
			const render = () =>
				history.apply({
					grid,
					support,
					values: grid.xy.map((value, i) => (i % 2 ? value : value + 12)),
				});
			for (let i = 0; i < 4; i++) render();
			const result = render();
			expect(result.every(Number.isFinite)).toBe(true);
			return result;
		}
		const below = displace({ offset: 210 }),
			above = displace({ offset: -210 });
		const edge = 2 * (15 * 31 + 9),
			center = 2 * (15 * 31 + 15);
		expect(below[edge]).toBeCloseTo(102);
		expect(above[edge]).toBeCloseTo(91.5, 1);
		expect(below[center]).toBeCloseTo(156.5, 1);
	});

	it("resets ring interpolation and temporal history without touching the current face region", () => {
		const { template } = fixture();
		const axis = Float32Array.from({ length: 31 }, (_, i) => 10 * i);
		const grid = gridPoints({ x: axis, y: axis });
		const history = backgroundWarp(size);
		function sample({ dx }: { dx: number }) {
			const values = grid.xy.map((v, i) => (i % 2 ? v : v + dx));
			return history.apply({ grid, values, support: template.reference });
		}
		const edge = 15 * 31 * 2,
			center = edge + 30;
		for (const t of [0, 0.25, 0.5, 0.75, 1, 1]) {
			const a = sample({ dx: 8 });
			expect(a[center]).toBeCloseTo(158);
			expect(a[edge]).toBeCloseTo(8 * (1 - t));
		}
		const next = sample({ dx: -5 });
		expect(next[center]).toBeCloseTo(145);
		history.reset();
		expect(sample({ dx: -5 })[edge]).toBe(-5);
	});
});
