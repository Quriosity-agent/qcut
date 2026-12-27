// @vitest-environment node
import { decodeMesh } from "../qcut-independent-effect/focus-stream.js";
import { describe, expect, it } from "vitest";
import {
	faceGeometry,
	surfacePacket,
} from "../qcut-independent-effect/tint-surface.js";
import {
	buildTint,
	cheekPlanes,
} from "../qcut-independent-effect/face-tint.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";
import { TINT_PROFILES } from "../qcut-independent-effect/face-tint-presets.js";

function surface() {
	const bytes = Buffer.alloc(33000);
	bytes.write("6e587acf18000000", 0, "hex");
	bytes.writeUInt32LE(248 * 5 * 6, 8);
	bytes.writeFloatLE(0.25, 24);
	bytes.writeFloatLE(-0.125, 28);
	bytes.write("5f2c286b16000000", 30000, "hex");
	bytes.writeUInt32LE(1113, 30008);
	bytes.writeUInt16LE(247, 30012);
	return bytes;
}
function subject() {
	return {
		points: Array.from({ length: 248 }, (_, i) => ({ x: i - 0.25, y: 2 * i })),
	};
}

describe("animated face tint", () => {
	it("uses authored XY only for fixed masks and rejects invalid positions", () => {
		const bytes = surface();
		bytes.writeFloatLE(334.25, 12);
		bytes.writeFloatLE(900, 16);
		const { points } = faceGeometry({ bytes, authored: true });
		expect([0, 4, 8, 12].map((i) => points.readFloatLE(i))).toEqual([
			334.25, 900, 0.25, -0.125,
		]);
		expect(faceGeometry({ bytes }).points.readDoubleLE(0)).toBe(0);
		bytes.writeFloatLE(Number.NaN, 12);
		expect(() => faceGeometry({ bytes, authored: true })).toThrow(/position/);
	});
	it("reserves independent index ranges for five faces without changing tint's first subject", () => {
		const bytes = surface();
		const single = faceGeometry({ bytes });
		const batch = faceGeometry({ bytes, crowd: true });
		expect(single.indices.length).toBe(1113 * 2);
		expect(batch.indices.length).toBe(5 * single.indices.length);
		expect(batch.points.length).toBe(248 * 5 * 16);
		for (let i = 0; i < 5; i++)
			expect(batch.indices.readUInt16LE(i * 1113 * 2)).toBe(247 + i * 248);
	});
	it("retains ordered face coordinates and zeroes the unused tail after a crowd leaves", () => {
		const primary = subject();
		const secondary = primary.points.map(({ x, y }) => ({ x: x + 500, y }));
		const sample = { points: [...primary.points, ...secondary] };
		const packet = surfacePacket({ sample, crowd: true });
		expect(packet.length).toBe(5 * 248 * 8);
		expect(packet.readFloatLE(248 * 8)).toBe(499.75);
		expect(packet.subarray(248 * 16).every((x) => x === 0)).toBe(true);
		const bytes = Buffer.concat([Buffer.alloc(4), packet]);
		bytes.writeFloatLE(2);
		expect(decodeMesh({ bytes, crowd: true })).toEqual(sample);
		expect(() => decodeMesh({ bytes })).toThrow(/size/);
		bytes.writeFloatLE(1);
		expect(() => decodeMesh({ bytes, crowd: true })).toThrow(/inactive/);
		bytes.writeFloatLE(6);
		expect(() => decodeMesh({ bytes, crowd: true })).toThrow(/presence/);
		expect(() =>
			surfacePacket({ sample: primary, eyes: true, crowd: true })
		).toThrow(/Conflicting/);
		expect(() =>
			surfacePacket({
				sample: { points: Array(6).fill(primary.points).flat() },
				crowd: true,
			})
		).toThrow(/vertex/);
	});
	it("projects two mirrored smoke sprites and holds the transparent end frame", () => {
		const screen = { width: 1080, height: 1920 };
		const profile = TINT_PROFILES.find((p) => p.layout === "red")!;
		expect(profile.streams).toHaveLength(2);
		for (const stream of profile.streams) {
			expect(stream).toMatchObject({
				hold: true,
				fps: 20,
				strips: [{ unnumberedFirst: true, frames: 31 }],
			});
		}
		const camera = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, -14];
		const planes = cheekPlanes({ ...screen, sample: { ...subject(), camera } });
		expect(planes[0]).toBeCloseTo(-planes[9]);
		expect(planes[2]).not.toEqual(planes[11]);
		expect(cheekPlanes({ ...screen, sample: null })).toEqual(Array(18).fill(0));
	});
	it("takes static UVs from the first slot and positions from the current frame", () => {
		const { points, indices } = faceGeometry({ bytes: surface() });
		expect(indices.readUInt16LE(0)).toBe(247);
		expect(points.length).toBe(248 * 16);
		expect(points.readFloatLE(8)).toBe(0.25);
		expect(points.readFloatLE(12)).toBe(-0.125);
		const packet = surfacePacket({ sample: subject() });
		expect(packet.readFloatLE(0)).toBe(-0.25);
		expect(packet.readFloatLE(247 * 8 + 4)).toBe(494);
	});
	it("rejects truncated arrays, malformed UVs and indices outside the first face", () => {
		const short = surface().subarray(0, 30008);
		expect(() => faceGeometry({ bytes: short })).toThrow(/array/);
		const index = surface();
		index.writeUInt16LE(248, 30012);
		expect(() => faceGeometry({ bytes: index })).toThrow(/index/);
		const invalid = surface();
		invalid.writeFloatLE(Number.NaN, 24);
		expect(() => faceGeometry({ bytes: invalid })).toThrow(/UV/);
		const sample = subject();
		sample.points[42].y = Infinity;
		expect(() => surfacePacket({ sample })).toThrow(/vertex/);
		sample.points.pop();
		expect(() => surfacePacket({ sample })).toThrow(/248/);
	});
	it("scales the coverage, tracks the reveal line and applies opacity only at final resolution", () => {
		const screen = { width: 1081, height: 1921 };
		const graph = layerGraph(screen);
		const profile = TINT_PROFILES.find((p) => p.layout === "green")!;
		const tint = buildTint({
			...screen,
			graph,
			profile,
			geometry: faceGeometry({ bytes: surface() }),
			shaders: profile.shaders.map(() => Buffer.from("void main(){}")),
			values: [1, 0.25],
		});
		tint.update({ sample: subject() });
		const [coverage, blur, final] = graph.passes;
		expect(coverage).toMatchObject({
			width: 270,
			height: 480,
			mesh: { vertices: 248, indices: 1113 },
		});
		expect(coverage.uniforms.size).toBeCloseTo(0.8);
		expect(blur).toMatchObject({
			width: 270,
			height: 480,
			inputs: { inputImageTexture: 1 },
		});
		expect(final.uniforms.alpha).toBe(0.25);
		expect(final.width).toBeUndefined();
		const clocks = graph.timing({ time: 0.25, seconds: 0.25, duration: 1 });
		const offset = blur.clockSlot * 32;
		expect(clocks.readFloatLE(offset)).toBeCloseTo(1 - 32 / screen.height);
		expect(clocks.readFloatLE(offset + 4)).toBeCloseTo(1 - 92 / screen.height);
		expect(clocks.readFloatLE(offset + 8)).toBe(0.25);
	});
});
