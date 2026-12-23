// @vitest-environment node
import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createCanvas } from "@napi-rs/canvas";
import { describe, expect, it, vi } from "vitest";
import {
	createSequenceBlend,
	sequenceFrameIndex,
} from "../qcut-independent-effect/sequence.js";
import { SEQUENCE_PRESETS } from "../qcut-independent-effect/sequence-presets.js";
import { prepareSequence } from "../qcut-independent-effect/sequence-stream.js";

describe("sequence texture timing", () => {
	it("uses stored duration at integer second boundaries", () => {
		const profile = { frames: 79, fps: 25 };
		expect(
			[0, 1, 2, 3].map((seconds) => sequenceFrameIndex({ profile, seconds }))
		).toEqual([0, 25, 49, 74]);
	});
	it("respects the duplicate atlas entry before a wrap", () => {
		const profile = { frames: 80, fps: 20, repeatAt: 65 };
		expect(
			[65, 66, 67, 80, 81].map((n) =>
				sequenceFrameIndex({ profile, seconds: (n + 0.25) / 20 })
			)
		).toEqual([65, 65, 66, 79, 0]);
	});
	it("keeps omitted speed distinct from an explicit slider", () => {
		const profile = { frames: 60, fps: 10, initialSpeed: 0.33 };
		expect(sequenceFrameIndex({ profile, seconds: 1 })).toBe(3);
		expect(sequenceFrameIndex({ profile, seconds: 1, value: 0.33 })).toBe(9);
		expect(sequenceFrameIndex({ profile, seconds: 1, value: 1 })).toBe(20);
	});
	it("rejects malformed times and controls", () => {
		const profile = { frames: 10, fps: 10 };
		expect(() => sequenceFrameIndex({ profile, seconds: -1 })).toThrow();
		expect(() =>
			sequenceFrameIndex({ profile, seconds: 0, value: Number.NaN })
		).toThrow();
	});
});

describe("sequence compositing", () => {
	const input = Uint8Array.of(100, 140, 200, 93);
	const frame = Uint8Array.of(50, 80, 100, 128);
	const size = { width: 1, height: 1 };
	const tex = { textureWidth: 1, textureHeight: 1 };
	for (const [blend, rgb] of [
		["normal", [100, 150, 200]],
		["screen", [130, 176, 222]],
		["add", [150, 198, 228]],
		["lighten", [100, 150, 200]],
	] as const) {
		it("applies premultiplied " + blend + " with source alpha", () => {
			const draw = createSequenceBlend({ ...size, profile: { ...tex, blend } });
			expect([...draw({ input, frame })]).toEqual([...rgb, 93]);
			expect([...input]).toEqual([100, 140, 200, 93]);
		});
	}
	it("center crops before filtering and applying opacity", () => {
		const profile = {
			textureWidth: 4,
			textureHeight: 1,
			blend: "normal" as const,
		};
		const draw = createSequenceBlend({ ...size, profile, secondaryValue: 0.5 });
		const strip = Uint8Array.of(
			0,
			0,
			0,
			255,
			20,
			60,
			40,
			255,
			80,
			120,
			200,
			255,
			0,
			0,
			0,
			255
		);
		expect([...draw({ input, frame: strip })]).toEqual([75, 115, 160, 93]);
		expect(() => draw({ input, frame })).toThrow();
		expect(() =>
			createSequenceBlend({ ...size, profile, secondaryValue: 2 })
		).toThrow();
	});
});

describe("local sequence assets", () => {
	it("verifies frame order and cleanly aborts after a cached draw", async () => {
		const root = await mkdtemp(path.join(tmpdir(), "effect-seq-"));
		vi.stubEnv("QCUT_JIANYING_EFFECT_MANAGED_PACKAGE_ROOT", root);
		try {
			const canvas = createCanvas(1, 1);
			const context = canvas.getContext("2d");
			context.fillStyle = "#ff0000";
			context.fillRect(0, 0, 1, 1);
			const red = canvas.toBuffer("image/png");
			context.clearRect(0, 0, 1, 1);
			const clear = canvas.toBuffer("image/png");
			const hash = createHash("sha256");
			for (const png of [red, clear])
				hash.update(createHash("sha256").update(png).digest());
			const profile = {
				...SEQUENCE_PRESETS[0],
				effectId: "",
				packageHash: "",
				directory: "",
				prefix: "p",
				frames: 2,
				fps: 1,
				textureWidth: 1,
				textureHeight: 1,
				blend: "normal" as const,
				size: red.length + clear.length,
				sha256: hash.digest("hex"),
			};
			const first = path.join(root, "p0.png");
			const second = path.join(root, "p1.png");
			const controller = new AbortController();
			const settings = {
				profile,
				width: 1,
				height: 1,
				frameRate: 24,
				signal: controller.signal,
			};
			await Promise.all([writeFile(first, clear), writeFile(second, red)]);
			await expect(prepareSequence(settings)).rejects.toThrow(/digest/);
			await Promise.all([writeFile(first, red), writeFile(second, clear)]);
			const draw = await prepareSequence(settings);
			const input = Uint8Array.of(30, 40, 50, 74);
			expect([...(await draw({ input, seconds: 0 }))]).toEqual([255, 0, 0, 74]);
			expect(await draw({ input, seconds: 1 })).toEqual(input);
			expect([...(await draw({ input, seconds: 0 }))]).toEqual([255, 0, 0, 74]);
			controller.abort();
			await expect(draw({ input, seconds: 0 })).rejects.toThrow();
			await expect(prepareSequence(settings)).rejects.toThrow();
		} finally {
			vi.unstubAllEnvs();
			await rm(root, { recursive: true, force: true });
		}
	});
});
