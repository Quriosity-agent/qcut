import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { VIGNETTE } from "../qcut-independent-effect/profiles.js";
import {
	discoverIndependentEffects,
	decodeVignette,
} from "../qcut-independent-effect/vignette-asset.js";
import { describe, expect, test, vi } from "vitest";
import {
	createVignette,
	renderVignette,
	vignetteTextureName,
} from "../qcut-independent-effect/vignette.js";

const pixel = new Uint8Array([255, 128, 64, 255]);
const black = new Uint8Array([0, 0, 0, 255]);
const single = {
	width: 1,
	height: 1,
	textureWidth: 1,
	textureHeight: 1,
	texture: black,
};
const frame = { ...single, amount: 1, input: pixel };

describe("vignette texture selection", () => {
	test.each([
		[1080, 1920, "9-16.png"],
		[480, 747, "9-16.png"],
		[480, 746, "3-4.png"],
		[480, 534, "3-4.png"],
		[480, 533, "1-1.png"],
		[480, 427, "1-1.png"],
		[480, 426, "4-3.png"],
		[480, 300, "4-3.png"],
		[16, 10, "16-9.png"],
		[854, 480, "16-9.png"],
	] as const)("selects %i × %i", (width, height, name) => {
		expect(vignetteTextureName({ width, height })).toBe(name);
	});
});

describe("vignette rendering", () => {
	test("uses the PNG's bottom row first and preserves the original arrays", () => {
		const input = new Uint8Array([...pixel, ...pixel]);
		const texture = new Uint8Array([0, 0, 0, 0, 0, 0, 0, 255]);
		const result = renderVignette({
			...frame,
			input,
			texture,
			height: 2,
			textureHeight: 2,
		});
		expect([...result]).toEqual([...black, ...pixel]);
		expect([...input]).toEqual([...pixel, ...pixel]);
		expect([...texture]).toEqual([0, 0, 0, 0, 0, 0, 0, 255]);
	});
	test("clamps at both edges and interpolates in the interior", () => {
		const input = new Uint8Array(16).fill(255);
		const texture = new Uint8Array([0, 0, 0, 0, 0, 0, 0, 255]);
		const result = renderVignette({
			...frame,
			width: 4,
			textureWidth: 2,
			input,
			texture,
		});
		expect([...result]).toEqual([
			255, 255, 255, 255, 191, 191, 191, 255, 64, 64, 64, 255, 0, 0, 0, 255,
		]);
	});
	test("reuses a mask across strength changes and keeps results independent", () => {
		const render = createVignette(single);
		const zero = render({ input: pixel, amount: 0 });
		expect([...render({ input: pixel, amount: 1 })]).toEqual([...black]);
		expect([...render({ input: pixel, amount: 0.5 })]).toEqual([
			128, 64, 32, 255,
		]);
		expect([...zero]).toEqual([...pixel]);
		expect(zero.buffer).not.toBe(pixel.buffer);
	});
	test("composites semitransparent pixels at the effect-video stage", () => {
		const input = new Uint8Array([127, 128, 223, 127]);
		expect([...renderVignette({ ...frame, input, amount: 0 })]).toEqual([
			159, 160, 255, 159,
		]);
		expect([...renderVignette({ ...frame, input })]).toEqual([
			96, 96, 168, 159,
		]);
	});
	test("keeps transparent pixels untouched", () => {
		const input = new Uint8Array([84, 171, 239, 0]);
		expect([...renderVignette({ ...frame, input })]).toEqual([...input]);
	});
	test("rejects inconsistent geometry, buffers, values and unsupported colors", () => {
		for (const override of [
			{ width: 0 },
			{ height: 1.5 },
			{ textureWidth: -1 },
			{ textureHeight: Number.NaN },
			{ texture: new Uint8Array(3) },
			{ input: new Uint8Array(8) },
			{ amount: Number.NaN },
			{ amount: 1.1 },
			{ amount: -0.1 },
			{ texture: pixel },
		]) {
			expect(() => renderVignette({ ...frame, ...override })).toThrow();
		}
	});
});

describe("optional vignette pack", () => {
	test("keeps built-ins ready without reading invalid PNGs into FFmpeg", async () => {
		const root = await mkdtemp(path.join(tmpdir(), "qcut-vignette-"));
		vi.stubEnv("QCUT_JIANYING_EFFECT_MANAGED_PACKAGE_ROOT", root);
		try {
			const library = await discoverIndependentEffects();
			expect(
				library.effects
					.filter((item) => item.supported)
					.map((item) => item.name)
			).toEqual(
				expect.arrayContaining([
					"镜像",
					"电影感画幅",
					"马赛克",
					"渐显开幕",
					"渐隐闭幕",
					"白色渐显",
				])
			);
			expect(
				library.effects.find((item) => item.effectId === VIGNETTE.effectId)
			).toMatchObject({
				installed: false,
				downloadable: false,
				supported: false,
			});
			const dir = path.join(
				root,
				VIGNETTE.effectId,
				VIGNETTE.packageHash,
				"amazingfeature",
				"texture",
				"fullScreen"
			);
			await mkdir(dir, { recursive: true });
			await writeFile(path.join(dir, "16-9.png"), Buffer.alloc(39978));
			await expect(
				decodeVignette({
					width: 854,
					height: 480,
					signal: new AbortController().signal,
				})
			).rejects.toThrow("Missing or invalid");
		} finally {
			vi.unstubAllEnvs();
			await rm(root, { recursive: true, force: true });
		}
	});
});
