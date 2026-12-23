// @vitest-environment node
import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createCanvas } from "@napi-rs/canvas";
import { describe, it, expect, vi } from "vitest";
import {
	openTextureSequences,
	streamIndex,
	selectStrip,
	hasTextureSequences,
} from "../qcut-independent-effect/seek-stream.js";
import { SEEK_RETRO_PRESETS } from "../qcut-independent-effect/seek-retro-presets.js";
import {
	countdownBlur,
	retroGraph,
	type RetroKind,
} from "../qcut-independent-effect/seek-retro.js";

describe("streamed frame selection", () => {
	it("selects the five layouts including exact ties and nearest-distance variants", () => {
		const strips = SEEK_RETRO_PRESETS[2].streams[0].strips;
		const choose = ({
			width,
			height,
			nearest = false,
		}: {
			width: number;
			height: number;
			nearest?: boolean;
		}) => selectStrip({ strips, width, height, nearest });
		expect(
			[
				[1, 1],
				[3, 4],
				[4, 3],
				[9, 16],
				[16, 9],
			].map(([width, height]) => choose({ width, height }))
		).toEqual(strips);
		expect(choose({ width: 14, height: 9 })).toBe(strips[2]);
		expect(choose({ width: 6, height: 7 })).toBe(strips[1]);
		expect(choose({ width: 87, height: 100, nearest: true })).toBe(strips[1]);
		expect(choose({ width: 87, height: 100 })).toBe(strips[0]);
		expect(() => selectStrip({ strips: [], width: 1, height: 1 })).toThrow(
			/layout/
		);
	});
	it("distinguishes float clip duration from direct indexing at 1080p playback frame 1028", () => {
		const clock = { fps: 30, frames: 17 };
		expect(
			[1028, 1029, 1027, 0, 1028].map((j) =>
				streamIndex({ ...clock, seconds: j / 24 })
			)
		).toEqual([10, 11, 8, 0, 10]);
		expect(streamIndex({ ...clock, seconds: 1028 / 24, indexed: true })).toBe(
			9
		);
		expect(streamIndex({ ...clock, seconds: 300, speed: 0 })).toBe(0);
		for (const patch of [
			{ seconds: -1 },
			{ speed: Number.NaN },
			{ frames: 0 },
			{ fps: 0 },
		]) {
			expect(() => streamIndex({ ...clock, seconds: 1, ...patch })).toThrow(
				RangeError
			);
		}
	});
	it("holds the final countdown frame without changing earlier seeks", () => {
		const clock = { fps: 16, frames: 48, hold: true };
		expect(
			[0, 2.5, 3, 30, 1].map((seconds) => streamIndex({ ...clock, seconds }))
		).toEqual([0, 40, 47, 47, 16]);
	});
	it("updates only changed frames and rejects reordered files even at identical total size", async () => {
		const root = await mkdtemp(path.join(tmpdir(), "qcut-stream-"));
		vi.stubEnv("QCUT_JIANYING_EFFECT_MANAGED_PACKAGE_ROOT", root);
		try {
			const canvas = createCanvas(2, 2);
			const ctx = canvas.getContext("2d");
			const images = ["red", "blue"].map((col) => {
				ctx.fillStyle = col;
				ctx.fillRect(0, 0, 2, 2);
				return canvas.toBuffer("image/png");
			});
			const digest = createHash("sha256");
			for (const bytes of images)
				digest.update(createHash("sha256").update(bytes).digest());
			const strip = {
				directory: ".",
				prefix: "clip",
				width: 2,
				height: 2,
				frames: 2,
				digits: 2,
				startIndex: 1,
				sha256: digest.digest("hex"),
				size: images[0].length + images[1].length,
			};
			const profile = {
				effectId: ".",
				packageHash: ".",
				streams: [{ fps: 2, strips: [strip] }],
			};
			expect(await hasTextureSequences({ profile })).toBe(false);
			const install = () =>
				Promise.all(
					images.map((bytes, index) =>
						writeFile(path.join(root, "clip0" + (index + 1) + ".png"), bytes)
					)
				);
			await install();
			expect(await hasTextureSequences({ profile })).toBe(true);
			const controller = new AbortController();
			const settings = {
				profile,
				width: 33,
				height: 17,
				signal: controller.signal,
			};
			const stream = await openTextureSequences(settings);
			if (!stream) throw new Error("Expected a stream");
			const timing = Buffer.alloc(16);
			const first = await stream.prepare({ seconds: 0, timing });
			expect(first.slice(0, 2)).toEqual([timing, Buffer.of(1)]);
			expect(first[2].subarray(0, 4)).toEqual(Buffer.of(255, 0, 0, 255));
			expect(await stream.prepare({ seconds: 0.2, timing })).toEqual([
				timing,
				Buffer.of(0),
			]);
			const next = await stream.prepare({ seconds: 0.6, timing });
			expect(next[2].subarray(0, 4)).toEqual(Buffer.of(0, 0, 255, 255));
			expect(await stream.prepare({ seconds: 0, timing })).toEqual(first);
			images.reverse();
			await install();
			await expect(openTextureSequences(settings)).rejects.toThrow(/digest/);
			controller.abort();
			await expect(stream.prepare({ seconds: 0, timing })).rejects.toThrow();
		} finally {
			vi.unstubAllEnvs();
			await rm(root, { recursive: true, force: true });
		}
	});
});
describe("retro material bindings", () => {
	function stages({
		kind,
		count = 3,
		values = [],
	}: {
		kind: RetroKind;
		count?: number;
		values?: number[];
	}) {
		const source = Buffer.from("uniform float time; void main() { }");
		return retroGraph({
			kind,
			width: 1080,
			height: 1920,
			values,
			fragments: Array.from({ length: count }, () => source),
		});
	}
	it("releases the background blur at the speed-adjusted cue", () => {
		expect(countdownBlur({ seconds: 1.649, speed: 2 })).toBe(2);
		expect(countdownBlur({ seconds: 1.65, speed: 2 })).toBe(0);
		expect(countdownBlur({ seconds: 2, speed: 1, amount: 0 })).toBe(0);
		expect(countdownBlur({ seconds: 5, speed: 0.5, amount: 0.75 })).toBe(1.5);
	});
	it("retains the scanline reference and zero texture strength", () => {
		const passes = stages({
			kind: "surveillance",
			count: 4,
			values: [0, 0, 0],
		});
		expect(passes[1].inputs._MainTex).toBe(-2);
		expect(passes[3].source).toContain("qClock.x");
		expect(passes[3].uniforms).toMatchObject({
			height: 4096,
			noiseAmount: 0,
			linesAmount: 0,
			count: 2,
		});
	});
	it("distinguishes zero sharpening from default sharpening", () => {
		expect(stages({ kind: "quality-90" })[1].uniforms?.amount).toBeCloseTo(
			0.065
		);
		expect(
			stages({ kind: "quality-90", values: [0, 0] })[1].uniforms?.amount
		).toBe(-0.25);
	});
	it("preserves layer order and requires every stage", () => {
		const paper = stages({ kind: "paper-frame" });
		expect(paper[1].inputs).toMatchObject({
			inputImageTexture: 1,
			_MainTex: -2,
		});
		expect(paper[2].inputs._MainTex).toBe(-3);
		expect(stages({ kind: "film-border-ii" })[0].inputs._MainTex).toBe(-2);
		expect(() => stages({ kind: "film-border", count: 2 })).toThrow(/Missing/);
		expect(() => stages({ kind: "film-border", count: 4 })).toThrow(
			/Unexpected/
		);
	});
});
