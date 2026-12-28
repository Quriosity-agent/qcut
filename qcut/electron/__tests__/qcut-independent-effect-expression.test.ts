// @vitest-environment node
import { describe, expect, it } from "vitest";
import { blendShapeOffsets } from "../qcut-independent-effect/face-blend-shape.js";
import { HEART_EYES } from "../qcut-independent-effect/face-expression-preset.js";
import { heartExpressionGraph } from "../qcut-independent-effect/face-expression.js";
import {
	decodeExpression,
	expressionBytes,
} from "../qcut-independent-effect/expression-stream.js";
import {
	decodePupils,
	pupilSurface,
} from "../qcut-independent-effect/face-pupil.js";
import {
	fittingBytes,
	fitVertices,
} from "../qcut-independent-effect/fitting-stream.js";
import {
	meshLayout,
	eyeSurface,
	crowdSurface,
} from "../qcut-independent-effect/tint-surface.js";

function packet() {
	const bytes = Buffer.alloc(expressionBytes);
	bytes.writeFloatLE(1);
	bytes.writeFloatLE(1, fittingBytes);
	for (let i = 0; i < fitVertices; i++)
		bytes.writeFloatLE(1, fittingBytes - 4 - i * 16);
	bytes.writeFloatLE(-1, expressionBytes - 48);
	return bytes;
}

function words(...values: number[]) {
	const bytes = Buffer.alloc(values.length * 4);
	for (const [i, v] of values.entries()) bytes.writeUInt32LE(v, i * 4);
	return bytes;
}
function record({
	key,
	type,
	data,
}: {
	key: number;
	type: number;
	data: Buffer;
}) {
	return Buffer.concat([words(key, data.length + 8, 0, type), data]);
}
function shape({
	indices = [1, 1219],
	amount = 2,
	weight = 1,
}: {
	indices?: number[];
	amount?: number;
	weight?: number;
} = {}) {
	const scale = Buffer.alloc(8);
	scale.writeDoubleLE(weight);
	const keys = Buffer.alloc(indices.length * 2);
	const values = Buffer.alloc(indices.length * 24);
	for (const [i, index] of indices.entries()) {
		keys.writeUInt16LE(index, i * 2);
		values.writeFloatLE(amount, i * 24);
		values.writeFloatLE(i * 0.25, i * 24 + 8);
		values.writeFloatLE(1, i * 24 + 16);
	}
	const pose = Buffer.concat([
		words(1, 0x4901bb09, 2, 3),
		record({ key: 0x510fadc0, type: 5, data: scale }),
		record({
			key: 0x9e46d684,
			type: 22,
			data: Buffer.concat([words(indices.length), keys]),
		}),
		record({
			key: 0x0a809326,
			type: 24,
			data: Buffer.concat([words(values.length / 4), values]),
		}),
	]);
	const channel = Buffer.concat([
		words(1, 0x5bbf8a9b, 2, 1),
		record({ key: 0xcfb0ab5f, type: 34, data: pose }),
	]);
	const body = Buffer.concat([
		words(0x363e9d02, 2, 1),
		record({ key: 0x091a4591, type: 34, data: channel }),
	]);
	return Buffer.concat([
		Buffer.from("%SerializedFormat%@\n"),
		words(2, 1),
		Buffer.alloc(36),
		words(1, 0x363e9d02, body.length),
		body,
	]);
}

describe("expression capture", () => {
	it("returns independent views of the synchronized primary and eye surfaces", () => {
		const bytes = packet();
		const frame = decodeExpression({ bytes });
		expect(frame?.maskSurface?.length).toBe(crowdSurface.width * 4);
		expect(frame?.eyeSurface?.length).toBe(eyeSurface.width * 4);
		expect(frame?.pupilSurface?.length).toBe(pupilSurface.width * 4);
		expect(frame?.fitted?.basis).toEqual([-1, ...Array(11).fill(0)]);
		expect(frame?.fitted?.positions.length).toBe(fitVertices * 16);
		expect(
			decodeExpression({ bytes: Buffer.alloc(expressionBytes) })
		).toBeNull();
	});
	it("rejects mixed counts, stale geometry and nonfinite projection columns", () => {
		const eyes = packet();
		eyes.writeFloatLE(2, fittingBytes);
		const orphan = Buffer.alloc(expressionBytes);
		orphan.writeFloatLE(1, fittingBytes);
		const inactive = packet();
		inactive.writeFloatLE(
			1,
			fittingBytes + meshLayout({ eyes: true }).packetBytes + 78 * 12
		);
		const projection = packet();
		projection.writeFloatLE(Number.NaN, expressionBytes - 4);
		for (const bytes of [
			eyes,
			orphan,
			inactive,
			projection,
			packet().subarray(4),
		])
			expect(() => decodeExpression({ bytes })).toThrow();
	});
	it("bounds pupil weights and validates inactive slots", () => {
		const bytes = Buffer.alloc(pupilSurface.width * 4);
		for (const count of [-1, 1.5, 6])
			expect(() => decodePupils({ bytes, count })).toThrow();
		for (const value of [Number.POSITIVE_INFINITY, -0.1, 65]) {
			bytes.writeFloatLE(value, 8);
			expect(() => decodePupils({ bytes, count: 1 })).toThrow();
		}
	});
	it("unpacks only sparse position offsets, ignoring normal deltas", () => {
		const data = blendShapeOffsets({ bytes: shape() });
		expect(data.length).toBe(1220 * 16);
		expect(data.readFloatLE(16)).toBe(2);
		expect(data.readFloatLE(1219 * 16 + 8)).toBe(0.25);
		expect(data.subarray(32, 1219 * 16).every((b) => b === 0)).toBe(true);
	});
	it("rejects duplicate, unsorted and out-of-range blend channels", () => {
		for (const bytes of [
			shape({ indices: [1, 1] }),
			shape({ indices: [2, 1] }),
			shape({ indices: [1220] }),
			shape({ amount: 99 }),
			shape({ weight: 0 }),
			shape().subarray(0, -1),
		])
			expect(() => blendShapeOffsets({ bytes })).toThrow();
	});
	it("projects the makeup before deformation through the authored intermediate size", () => {
		const triangles = { points: Buffer.alloc(48), indices: Buffer.alloc(6) };
		const frame = decodeExpression({ bytes: packet() });
		const g = heartExpressionGraph({
			width: 1080,
			height: 1920,
			assets: { face: triangles, eyes: { iris: triangles, mask: triangles } },
			basis: () => frame?.fitted?.basis ?? [],
		});
		expect(HEART_EYES.name).toBe("我爱了");
		expect(g.passes[0]).toMatchObject({ width: 256, height: 256 });
		expect(g.passes.at(-3)).toMatchObject({ width: 720, height: 1280 });
		expect(g.passes.at(-2)?.inputs.surface).toBe(-1);
		expect(
			g.timing({ seconds: 0, time: 0, duration: 1 }).byteLength
		).toBeGreaterThan(0);
	});
});
