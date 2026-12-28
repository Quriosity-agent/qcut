// @vitest-environment node
import { describe, it, expect } from "vitest";
import { CAMERA_BYTES } from "../qcut-independent-effect/effect-landmarks.js";
import { decodeEyeMakeup } from "../qcut-independent-effect/face-makeup-stream.js";
import { EYE_MAKEUP } from "../qcut-independent-effect/face-makeup-presets.js";
import { meshLayout } from "../qcut-independent-effect/tint-surface.js";
import { contourIndices } from "../qcut-independent-effect/panel-contour.js";
import { panelMeshBytes } from "../qcut-independent-effect/panel-packet.js";
const maskEnd = meshLayout({ crowd: true }).packetBytes;
const eyeEnd = maskEnd + meshLayout({ eyes: true }).packetBytes;
const contourStart = eyeEnd + CAMERA_BYTES;

function packet() {
	const bytes = Buffer.alloc(contourStart + panelMeshBytes);
	for (const start of [0, maskEnd, eyeEnd]) bytes.writeFloatLE(1, start);
	bytes.writeFloatLE(12, 4);
	bytes.writeFloatLE(24, maskEnd + 4);
	bytes.writeFloatLE(0.75, contourStart);
	return bytes;
}
describe("face makeup and two-stage reshape", () => {
	it("transports independent eye and mask supports with the primary contour", () => {
		const bytes = packet();
		const frame = decodeEyeMakeup({ bytes });
		expect(frame?.maskSurface?.readFloatLE(0)).toBe(12);
		expect(frame?.eyeSurface?.readFloatLE(0)).toBe(24);
		expect(frame?.contour?.readFloatLE(0)).toBe(0.75);
		expect(decodeEyeMakeup({ bytes: bytes.fill(0) })).toBeNull();
	});
	it("fails closed on missing, truncated, orphaned or invalid geometry", () => {
		const bytes = packet();
		expect(() => decodeEyeMakeup({ bytes: bytes.subarray(1) })).toThrow(/size/);
		bytes.writeFloatLE(2, maskEnd);
		expect(() => decodeEyeMakeup({ bytes })).toThrow(/counts/);
		bytes.writeFloatLE(1, maskEnd);
		bytes.writeFloatLE(NaN, contourStart);
		expect(() => decodeEyeMakeup({ bytes })).toThrow(/contour/);
		bytes.fill(0, 0, contourStart);
		expect(() => decodeEyeMakeup({ bytes })).toThrow(/contour/);
	});
	it("inserts the four canvas corners only for the short contour topology", () => {
		const bytes = Buffer.alloc(12 + 1785 * 2);
		Buffer.from("5f2c286b16000000f9060000", "hex").copy(bytes);
		bytes.writeUInt16LE(310, 12);
		const packed = contourIndices({ bytes, makeup: true });
		expect(packed.length).toBe(1791 * 2);
		expect(packed.readUInt16LE(12)).toBe(314);
		expect(() => contourIndices({ bytes })).toThrow(/topology/);
		bytes.writeUInt16LE(311, 12);
		expect(() => contourIndices({ bytes, makeup: true })).toThrow(/index/);
	});
	it("shares topology while keeping each scene and texture set distinct", () => {
		const [a, b] = EYE_MAKEUP;
		expect(a.mask).toBe(b.mask);
		expect(a.eye).toBe(b.eye);
		expect(a.scene.sha256).not.toBe(b.scene.sha256);
		expect(a.images).toHaveLength(2);
		expect(b.images).toHaveLength(3);
		expect(a.streams).toHaveLength(0);
		expect(b.streams[0].strips[0].startIndex).toBe(1);
	});
});
