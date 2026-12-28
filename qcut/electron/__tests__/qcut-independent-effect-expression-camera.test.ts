import { describe, expect, it } from "vitest";
import {
	decodeExpression,
	decodeExpressionCamera,
	expressionBytes,
} from "../qcut-independent-effect/expression-stream.js";
import {
	CAMERA_BYTES,
	LANDMARK_BYTES,
} from "../qcut-independent-effect/effect-landmarks.js";
import {
	fitVertices,
	fittingBytes,
} from "../qcut-independent-effect/fitting-stream.js";

function expressionCamera() {
	const bytes = Buffer.alloc(expressionBytes + CAMERA_BYTES);
	bytes.writeFloatLE(1);
	bytes.writeFloatLE(1, fittingBytes);
	for (let i = 0; i < fitVertices; i++)
		bytes.writeFloatLE(1, fittingBytes - 4 - i * 16);
	bytes.writeFloatLE(-1, expressionBytes - 48);
	bytes.writeFloatLE(1, expressionBytes);
	bytes.writeFloatLE(155, expressionBytes + 4);
	bytes.writeFloatLE(1, expressionBytes + LANDMARK_BYTES);
	bytes.writeFloatLE(-40, bytes.length - 4);
	return bytes;
}

describe("expression camera capture", () => {
	it("preserves the face surface and exposes a matching camera and 106 landmarks", () => {
		const bytes = expressionCamera();
		const result = decodeExpressionCamera({ bytes });
		expect(result?.points).toHaveLength(248);
		expect(result?.landmarks).toHaveLength(106);
		expect(result?.landmarks?.[0].x).toBe(155);
		expect(result?.camera?.[11]).toBe(-40);
		expect(result?.fitted?.basis?.[0]).toBe(-1);
		expect(() => decodeExpression({ bytes })).toThrow();
	});
	it("returns an empty slot only when both packets are empty", () => {
		const bytes = expressionCamera();
		bytes.fill(0, 0, expressionBytes);
		expect(() => decodeExpressionCamera({ bytes })).toThrow();
		bytes.fill(0);
		expect(decodeExpressionCamera({ bytes })).toBeNull();
		const orphan = expressionCamera().fill(0, expressionBytes);
		expect(() => decodeExpressionCamera({ bytes: orphan })).toThrow();
	});
	it("rejects bad camera data and incomplete packets", () => {
		const bytes = expressionCamera();
		bytes.writeFloatLE(Number.NaN, bytes.length - 4);
		expect(() => decodeExpressionCamera({ bytes })).toThrow();
		expect(() =>
			decodeExpressionCamera({ bytes: bytes.subarray(0, expressionBytes) })
		).toThrow();
	});
});
