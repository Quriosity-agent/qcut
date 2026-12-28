import { describe, expect, it, vi, onTestFinished } from "vitest";
import * as catalog from "../jianying-effect/catalog.js";
import * as expression from "../qcut-independent-effect/expression-stream.js";
import { CAMERA_BYTES } from "../qcut-independent-effect/effect-landmarks.js";
import {
	expressionStickerPaths,
	decodeHeadExpression,
	decodeStyleExpression,
} from "../qcut-independent-effect/expression-sticker-stream.js";
import { headPacketBytes } from "../qcut-independent-effect/effect-head.js";
import { expressionBytes } from "../qcut-independent-effect/expression-stream.js";
import {
	expressionPlanes,
	headHistory,
	headPlacement,
	pearlMotion,
} from "../qcut-independent-effect/face-expression-motion.js";
import {
	expressionAtlas,
	expressionStickerAssets,
} from "../qcut-independent-effect/face-expression-sticker.js";
import { CUTE_STICKER } from "../qcut-independent-effect/face-expression-cute.js";
import { PEARLS_STICKER } from "../qcut-independent-effect/face-expression-pearls.js";
import {
	liquifyActions,
	liquifyScene,
} from "../qcut-independent-effect/liquify-assets.js";

function packed({
	kind,
	values,
}: {
	kind: "indices" | "actions";
	values: number[];
}) {
	const indices = kind === "indices";
	const prefix = Buffer.from(indices ? "FDV6_Indices" : "FS_V6Params_7_12");
	const size = indices ? 2 : 4;
	const payload = Buffer.alloc(12 + values.length * size);
	payload.writeUInt32LE(indices ? 0x6b282c5f : 0xcf7a586e);
	payload.writeUInt32LE(indices ? 22 : 24, 4);
	payload.writeUInt32LE(values.length, 8);
	for (const [i, value] of values.entries()) {
		if (indices) payload.writeUInt16LE(value, 12 + size * i);
		else payload.writeFloatLE(value, 12 + size * i);
	}
	return Buffer.concat([prefix, payload]);
}

describe("Expression sticker surfaces", () => {
	const canvas = { width: 480, height: 640 };
	it("skips model discovery when no sticker package root is configured", () => {
		const packages = vi
			.spyOn(catalog, "qcutManagedEffectPackageRoot")
			.mockReturnValue(null);
		const models = vi
			.spyOn(expression, "expressionPaths")
			.mockReturnValue(undefined);
		onTestFinished(() => {
			packages.mockRestore();
			models.mockRestore();
		});
		for (const profile of [CUTE_STICKER, PEARLS_STICKER]) {
			expect(expressionStickerPaths({ profile })).toBeUndefined();
		}
		expect(models).not.toHaveBeenCalled();
	});
	const camera = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 2, -40];
	it("reads the earlier packed vectors and rejects truncated or non-finite steps", () => {
		const values = [1, 1, 0, 0, 0, 0, 74, 1, 0.5];
		const step = packed({ kind: "actions", values });
		const indices = packed({
			kind: "indices",
			values: Array.from({ length: 13416 }, (_, i) => i % 2270),
		});
		const scene = liquifyScene({ bytes: Buffer.concat([indices, step]) });
		expect(Array.from(scene.actions)).toEqual(values);
		expect(scene.indices[2270]).toBe(0);
		expect(() => liquifyActions({ bytes: step.subarray(0, -1) })).toThrow();
		step.writeFloatLE(Number.NaN, step.length - 4);
		expect(() => liquifyActions({ bytes: step })).toThrow();
	});
	it("fails closed when the head or expression packet is incomplete", () => {
		const bytes = Buffer.alloc(expressionBytes + headPacketBytes);
		expect(decodeHeadExpression({ bytes })).toBeNull();
		expect(() =>
			decodeHeadExpression({ bytes: bytes.subarray(0, -1) })
		).toThrow();
		bytes[bytes.length - 1] = 1;
		expect(() => decodeHeadExpression({ bytes })).toThrow();
	});
	it("validates style textures even on missed detections", () => {
		const bytes = Buffer.alloc(
			expressionBytes + CAMERA_BYTES + 24 + 512 * 512 * 4
		);
		expect(decodeStyleExpression({ bytes })).toBeNull();
		expect(() =>
			decodeStyleExpression({ bytes: bytes.subarray(0, -1) })
		).toThrow();
		bytes[bytes.length - 1] = 1;
		expect(() => decodeStyleExpression({ bytes })).toThrow("Orphaned");
	});
	it("samples the previous head position while projecting the scaled current pose", () => {
		const current = camera.slice();
		current[9] = 2;
		const rows = headPlacement({ ...canvas, previous: camera, current });
		expect(rows).toHaveLength(15);
		expect(rows.slice(9, 12)).toEqual([0, 1, 0]);
		expect(rows[2] / rows[8]).toBeCloseTo(-1);
		expect(rows[5] / rows[8]).toBeCloseTo(-1);
		expect(rows[13]).toBeCloseTo(Math.sqrt(3) / 40);
	});
	it("offers no drawable planes after loss and distinct left and right attachments", () => {
		expect(
			expressionPlanes({
				...canvas,
				planes: [{ offset: [-2, 0, 0], scale: [1, 1] }],
				sample: null,
			})
		).toEqual(Array<number>(9).fill(0));
		const rows = expressionPlanes({
			...canvas,
			planes: [
				{ offset: [-2, 0, 0], scale: [1, 1] },
				{ offset: [2, 0, 0], scale: [1, 1] },
			],
			sample: { points: [], camera },
		});
		expect(rows).toHaveLength(18);
		expect(rows[2]).toBeGreaterThan(0);
		expect(rows[11]).toBeLessThan(0);
	});
	it("preserves the last camera on loss until the timeline goes backwards", () => {
		const prior = headHistory({ initial: camera });
		const next = [...camera];
		next[9] = 4;
		expect(prior({ current: next, seconds: 0 })).toBe(camera);
		expect(prior({ current: next, seconds: 0 })).toBe(camera);
		expect(prior({ seconds: 1 })).toBe(next);
		expect(prior({ seconds: 2 })).toBe(next);
		expect(prior({ current: camera, seconds: 3 })).toBe(next);
		expect(prior({ seconds: 0 })).toBe(camera);
	});
	it("ticks waves once per frame and restarts blink tracking after a seek", () => {
		const state = pearlMotion(canvas);
		const sample = { points: [], pupilSurface: Buffer.alloc(78 * 12) };
		const first = state({ sample, seconds: 0 });
		expect(first[0]).toBeCloseTo(-2.0184);
		expect(state({ sample, seconds: 0 })).toEqual(first);
		for (let i = 1; i <= 10; i++)
			expect(state({ sample, seconds: i / 60 })[3]).toBe(1);
		state({ sample, seconds: 0.25, eyeBlink: true });
		for (let i = 1; i <= 9; i++) state({ sample, seconds: 0.25 + i / 60 });
		expect(state({ sample, seconds: 1 })[3]).toBeGreaterThan(1);
		expect(state({ sample, seconds: 0 })).toEqual(first);
		expect(() => state({ sample, seconds: -1 })).toThrow();
	});
	it("enforces mask, animation and atlas slots before file access", async () => {
		expect(
			expressionAtlas({ data: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], empty: -1 })
		).toEqual([0, 1, 2, 3, 4, 5, 6, 7, -1, 8, 9]);
		expect(CUTE_STICKER.streams[0].fps).toBe(8);
		expect(PEARLS_STICKER.streams[1].fps).toBe(18);
		await expect(
			expressionStickerAssets({ profile: { ...CUTE_STICKER, files: [] } })
		).resolves.toBeUndefined();
		await expect(
			expressionStickerAssets({ profile: { ...PEARLS_STICKER, streams: [] } })
		).resolves.toBeUndefined();
	});
});
