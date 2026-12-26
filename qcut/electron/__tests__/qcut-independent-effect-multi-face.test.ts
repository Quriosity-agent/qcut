import { landmarkSize } from "../qcut-independent-effect/landmark-frame.js";
import { describe, expect, it } from "vitest";
import {
	decodeMultiFace,
	decodeTrackedFaces,
} from "../qcut-independent-effect/effect-landmarks.js";
import { SEEK_FACE_PROFILES } from "../qcut-independent-effect/seek-face-presets.js";
import {
	multiFaceEnabled,
	secondaryFaceProfile,
} from "../qcut-independent-effect/multi-face.js";

describe("multi-face capture", () => {
	it.each([
		[960, 640, 640, 426],
		[1024, 768, 640, 480],
		[1920, 1080, 640, 360],
		[1080, 1920, 360, 640],
	])("orients paired detector frames at %i × %i", (width, height, w, h) => {
		expect(
			landmarkSize({ width, height, lumi: true, multiFace: true })
		).toEqual({ width: w, height: h });
	});
	it("enables only the two verified dual captures", () => {
		expect(multiFaceEnabled({ effectId: "7399499074409385250" })).toBe(true);
		expect(multiFaceEnabled({ effectId: "7399497823823154432" })).toBe(true);
		expect(multiFaceEnabled({ effectId: "7395461320050593064" })).toBe(false);
	});
	it("keeps the second halo's initial pitch and yaw separate from the primary", () => {
		const profile = SEEK_FACE_PROFILES.find(
			(p) => p.effectId === "7399499074409385250"
		);
		if (!profile) throw new Error("Missing halo");
		const secondary = secondaryFaceProfile({ profile });
		expect(secondary?.rig.follow).toEqual([-0.0845929, -0.1042966]);
		expect(profile.rig.follow).toEqual([-0.2419348, 0.0747445]);
		expect(secondary?.streams).toBe(profile.streams);
	});
	it.each([
		216, 228,
	])("keeps both %i-float samples in publication order", (length) => {
		const packet = Buffer.alloc(2 * 4 * length);
		expect(decodeMultiFace({ bytes: packet })).toBeNull();
		packet.writeFloatLE(1);
		packet.writeFloatLE(46, 4);
		if (length === 228) packet.writeFloatLE(-51, 4 * 227);
		expect(decodeMultiFace({ bytes: packet })?.secondary).toBeUndefined();
		packet.writeFloatLE(1, length * 4);
		packet.writeFloatLE(8, length * 4 + 4);
		if (length === 228) packet.writeFloatLE(-61, 4 * (length + 227));
		const sample = decodeMultiFace({ bytes: packet });
		expect(sample?.points[0].x).toBe(46);
		expect(sample?.secondary?.points[0].x).toBe(8);
		expect(sample?.secondary?.camera?.[11]).toBe(
			length === 228 ? -61 : undefined
		);
		packet.writeFloatLE(Number.NaN, length * 4 + 4);
		expect(() => decodeMultiFace({ bytes: packet })).toThrow(/pose/);
	});
	it("keeps the camera record aligned after a tracking header", () => {
		const bytes = Buffer.alloc(8 + 228 * 8);
		bytes.writeUInt32LE(8);
		bytes.writeFloatLE(1, 8);
		bytes.writeFloatLE(-49, 8 + 227 * 4);
		const face = decodeTrackedFaces({ bytes });
		expect(face?.camera?.[11]).toBe(-49);
		expect(face?.trackId).toBe(7);
		expect(face?.secondary).toBeUndefined();
	});
	it("matches track headers to both slots and preserves identifier zero", () => {
		const bytes = Buffer.alloc(8 + 2 * 864);
		expect(decodeTrackedFaces({ bytes })).toBeNull();
		bytes.writeUInt32LE(1);
		bytes.writeFloatLE(1, 8);
		expect(decodeTrackedFaces({ bytes })?.trackId).toBe(0);
		bytes.writeUInt32LE(5, 4);
		bytes.writeFloatLE(1, 872);
		const pair = decodeTrackedFaces({ bytes });
		expect([pair?.trackId, pair?.secondary?.trackId]).toEqual([0, 4]);
		bytes.writeUInt32LE(1, 4);
		expect(() => decodeTrackedFaces({ bytes })).toThrow(/identifiers/);
		bytes.writeUInt32LE(0, 4);
		expect(() => decodeTrackedFaces({ bytes })).toThrow(/identifiers/);
		bytes.writeFloatLE(0, 872);
		bytes.writeFloatLE(0, 8);
		expect(() => decodeTrackedFaces({ bytes })).toThrow(/identifiers/);
		expect(() => decodeTrackedFaces({ bytes: bytes.subarray(1) })).toThrow(
			/packet/
		);
	});
	it("rejects a truncated or orphaned second capture", () => {
		expect(() => decodeMultiFace({ bytes: Buffer.alloc(1727) })).toThrow(
			/size/
		);
		const bytes = Buffer.alloc(1728);
		bytes.writeFloatLE(1, 864);
		expect(() => decodeMultiFace({ bytes })).toThrow(/primary/);
	});
});
