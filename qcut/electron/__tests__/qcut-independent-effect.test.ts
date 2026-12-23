import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { effectEncodeArgs } from "../jianying-effect/media-args.js";
import { independentEffectLibrary } from "../qcut-independent-effect/profiles.js";
import { createIndependentEffectFrame } from "../qcut-independent-effect/frame.js";
import {
	effectWindow,
	renderIndependentEffect,
} from "../qcut-independent-effect/render.js";

function lookup({ name }: { name: string }) {
	const profile = independentEffectLibrary().effects.find(
		(entry) => entry.name === name
	);
	if (!profile) throw new Error(`Missing test profile: ${name}`);
	return profile;
}

describe("independent effect frames", () => {
	it("keeps row order, channel order, and input ownership when mirroring", () => {
		const render = createIndependentEffectFrame({
			definition: lookup({ name: "镜像" }),
			width: 2,
			height: 2,
		});
		const input = Buffer.from(Array.from({ length: 16 }, (_, i) => i));
		expect([...render({ input })]).toEqual([
			4, 5, 6, 7, 0, 1, 2, 3, 12, 13, 14, 15, 8, 9, 10, 11,
		]);
		expect(input[0]).toBe(0);
		expect(() => render({ input: input.subarray(1) })).toThrow("RGBA");
	});
	it.each([
		{ width: 854, height: 480, bars: 67 },
		{ width: 480, height: 640, bars: 92 },
		{ width: 1080, height: 1920, bars: 270 },
	])("selects film bars for $width x $height", ({ width, height, bars }) => {
		const input = new Uint8Array(width * height * 4).fill(255);
		const definition = lookup({ name: "电影感画幅" });
		const output = createIndependentEffectFrame({ definition, width, height })({
			input,
		});
		for (const y of [bars - 1, bars, height - bars - 1, height - bars]) {
			const pixel = output.slice(y * width * 4, y * width * 4 + 4);
			const value = y < bars || y >= height - bars ? 0 : 255;
			expect([...pixel]).toEqual([value, value, value, 255]);
		}
		const bypass = createIndependentEffectFrame({
			definition,
			width,
			height,
			adjustValues: [{ key: "effects_adjust_range", value: 0 }],
		});
		expect(Buffer.from(bypass({ input })).equals(input)).toBe(true);
	});
	it.each([
		{ amount: 0, first: 5 },
		{ amount: 0.25, first: 7 },
		{ amount: 0.5, first: 11 },
		{ amount: 0.75, first: 19 },
		{ amount: 1, first: 43 },
	])("aligns partial mosaic cells at $amount", ({ amount, first }) => {
		const input = new Uint8Array(854 * 480 * 4);
		for (let i = 0; i < input.length; i += 4) input[i] = (i / 4) % 854;
		const frame = createIndependentEffectFrame({
			definition: lookup({ name: "马赛克" }),
			width: 854,
			height: 480,
			adjustValues: [{ key: "effects_adjust_blur", value: amount }],
		})({ input });
		expect(frame[(first - 1) * 4]).toBe(frame[0]);
		expect(frame[first * 4]).not.toBe(frame[0]);
	});
	it("rejects unverified revisions, mismatched controls and duplicate assignments", () => {
		const options = {
			definition: lookup({ name: "马赛克" }),
			width: 8,
			height: 8,
		};
		expect(() =>
			createIndependentEffectFrame({
				...options,
				definition: { ...options.definition, packageHash: "other" },
			})
		).toThrow("version");
		const slider = { key: "effects_adjust_blur", value: 0.5 };
		for (const adjustValues of [
			[slider, slider],
			[{ ...slider, key: "other" }],
			[{ ...slider, value: NaN }],
			[{ ...slider, value: 2 }],
		]) {
			expect(() =>
				createIndependentEffectFrame({ ...options, adjustValues })
			).toThrow("adjustment");
		}
	});
	it("runs fades on local time with a distinct unadjusted clock", () => {
		const options = {
			definition: lookup({ name: "白色渐显" }),
			width: 1,
			height: 1,
		};
		const input = Uint8Array.of(0, 0, 0, 255);
		const frame = { input, seconds: 1.8, duration: 3 };
		expect(createIndependentEffectFrame(options)(frame)[0]).toBe(255);
		expect(
			createIndependentEffectFrame({
				...options,
				adjustValues: [{ key: "effects_adjust_speed", value: 0.33 }],
			})(frame)[0]
		).toBe(254);
	});
});

describe("independent video contract", () => {
	it("rounds start and duration separately and refuses zero active frames", () => {
		expect(
			effectWindow({ startSeconds: 0.5, durationSeconds: 0.5, frameRate: 25 })
		).toEqual({ first: 13, end: 26 });
		expect(() =>
			effectWindow({ startSeconds: 0, durationSeconds: 0.001, frameRate: 24 })
		).toThrow("zero");
	});
	it("preserves every source audio track and accepts silent clips", () => {
		const args = effectEncodeArgs({
			width: 800,
			height: 600,
			frameRate: 24,
			rawPath: "pipe:0",
			inputPath: "a.mov",
			outputPath: "b.mp4",
		});
		expect(args).toContain("1:a?");
		expect(args[args.indexOf("-c:a") + 1]).toBe("copy");
	});
	it("does not open the encoder for cancelled renders or unsafe paths", async () => {
		const dir = await mkdtemp(path.join(tmpdir(), "qcut-effect-"));
		try {
			const inputPath = path.join(dir, "in.mp4");
			const outputPath = path.join(dir, "out.mp4");
			await Promise.all([
				writeFile(inputPath, "source"),
				writeFile(outputPath, "previous"),
			]);
			const request = {
				definition: lookup({ name: "镜像" }),
				inputPath,
				outputPath,
				width: 16,
				height: 16,
				startSeconds: 0,
				durationSeconds: 1,
				frameRate: 24,
			};
			await expect(renderIndependentEffect(request)).rejects.toThrow("exists");
			await expect(
				renderIndependentEffect({
					...request,
					force: true,
					outputPath: inputPath,
				})
			).rejects.toThrow("overwrite");
			await expect(
				renderIndependentEffect({
					...request,
					force: true,
					signal: AbortSignal.abort(new Error("cancelled")),
				})
			).rejects.toThrow("cancelled");
			expect(await readFile(outputPath, "utf8")).toBe("previous");
			expect(await readFile(inputPath, "utf8")).toBe("source");
		} finally {
			await rm(dir, { recursive: true, force: true });
		}
	});
});
