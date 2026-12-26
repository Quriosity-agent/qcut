import { describe, it, expect } from "vitest";
import { warpControls } from "../qcut-independent-effect/warp-overlay.js";
import { WARP_OVERLAYS } from "../qcut-independent-effect/warp-overlay-presets.js";
import {
	decodeWarpFill,
	startCapture,
} from "../qcut-independent-effect/focus-stream.js";
import { TRACKED_LANDMARK_BYTES } from "../qcut-independent-effect/effect-landmarks.js";
import {
	meshLayout,
	vertexCount,
} from "../qcut-independent-effect/tint-surface.js";

const { packetBytes } = meshLayout({ crowd: true });
function slots({ count }: { count: number }) {
	const bytes = Buffer.alloc(packetBytes + TRACKED_LANDMARK_BYTES);
	bytes.writeFloatLE(count);
	for (let i = 0; i < Math.min(count, 2); i++) {
		const offset = packetBytes + 8 + ((TRACKED_LANDMARK_BYTES - 8) * i) / 2;
		bytes.writeUInt32LE(7 + i, packetBytes + 4 * i);
		bytes.writeFloatLE(1, offset);
		bytes.writeFloatLE(321 + i, offset + 4);
		bytes.writeFloatLE(456 + i, 4 + 8 * vertexCount * i);
	}
	return bytes;
}
describe("Lumi painted deformation", () => {
	it("publishes up to five meshes alongside independent primary and secondary warp landmarks", () => {
		for (const count of [1, 2, 5, 2, 1]) {
			const sample = decodeWarpFill({ bytes: slots({ count }) });
			expect(sample?.points).toHaveLength(count * vertexCount);
			expect(sample?.points[0].x).toBe(456);
			expect(sample?.landmarks?.[0].x).toBe(321);
			expect(sample?.trackId).toBe(6);
			expect(sample?.secondary?.trackId).toBe(count < 2 ? undefined : 7);
			expect(sample?.secondary?.points[0].x).toBe(count < 2 ? undefined : 322);
		}
		expect(decodeWarpFill({ bytes: slots({ count: 0 }) })).toBeNull();
	});
	it("rejects partial, repeated and unpaired subjects", () => {
		const both = slots({ count: 2 });
		const missing = slots({ count: 1 });
		missing.writeFloatLE(2);
		const ghost = slots({ count: 0 });
		ghost.writeFloatLE(1);
		const dup = Buffer.from(both);
		dup.writeUInt32LE(7, packetBytes + 4);
		for (const bytes of [both.subarray(1), dup, missing, ghost])
			expect(() => decodeWarpFill({ bytes })).toThrow();
	});
	it("forbids mixed capture layouts before starting the tracker", () => {
		const args = {
			width: 480,
			height: 640,
			signal: new AbortController().signal,
			detail: true,
			warp: true,
			decode: decodeWarpFill,
			packetSize: packetBytes + TRACKED_LANDMARK_BYTES,
		};
		expect(() => startCapture(args)).toThrow(/warp fill/);
		expect(() =>
			startCapture({
				...args,
				projection: "base",
				lumiFill: true,
				crowd: true,
				mesh: true,
			})
		).toThrow(/warp fill/);
	});
	it("keeps opacity independent of distortion and scale", () => {
		const [weathered, bruise] = WARP_OVERLAYS;
		expect(warpControls({ profile: weathered, values: [] })).toMatchObject({
			gain: 0.95,
			alpha: 0.5,
			size: 0.5,
		});
		expect(
			warpControls({ profile: weathered, values: [0, 0.75, 1] })
		).toMatchObject({ gain: 0, alpha: 1, size: 0.75 });
		expect(warpControls({ profile: bruise, values: [0, 1] })).toMatchObject({
			gain: 1,
			opacity: 0,
		});
		expect(warpControls({ profile: bruise, values: [1, 0] })).toMatchObject({
			gain: 0,
			opacity: 1,
		});
		for (const value of [NaN, Infinity, -1, 1.01])
			expect(() =>
				warpControls({ profile: bruise, values: [0, value] })
			).toThrow();
	});
});
