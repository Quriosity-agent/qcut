// @vitest-environment node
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
