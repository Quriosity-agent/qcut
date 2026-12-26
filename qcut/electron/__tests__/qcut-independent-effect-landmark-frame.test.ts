import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
	landmarkSampler,
	landmarkSize,
} from "../qcut-independent-effect/landmark-frame.js";

describe("effect landmark transport", () => {
	it.each([
		[480, 640, 350, 467],
		[1080, 1920, 262, 467],
		[240, 640, 240, 640],
		[360, 960, 240, 640],
	])("uses the portrait capture dimensions at %dx%d", (width, height, w, h) => {
		const params = { width, height, lumi: true, portrait: true };
		expect(landmarkSize(params)).toEqual({ width: w, height: h });
		expect(landmarkSampler(params)).toBeUndefined();
	});
	// Digests from algorithm_frame.resize_rgba across all RGBA channels.
	it.each([
		[
			1080,
			1920,
			true,
			360,
			640,
			"e194c35520a0c745f2dcf2ec9d15195fd50ed07d89869fc29ab2790cd5ce9784",
		],
		[
			1080,
			1920,
			false,
			128,
			227,
			"8f4c09d0f00c1d368b8c3451c1c134596e5e183e2069dc7f55e2e003f8e2b022",
		],
		[
			480,
			640,
			false,
			168,
			224,
			"06f420e6ed14f113e814d90906b0c28171435373d00a5de6e3d854326f9000b5",
		],
		[
			129,
			225,
			false,
			128,
			224,
			"cfe7fd0fa06a23dde3be568b046067efb46cbfd4680f8d1954488ebb5dbe5c02",
		],
		[
			1280,
			720,
			false,
			398,
			224,
			"2c80c1dea4aaf34c4b13db2885e0017d0c652a0d9dc2f69f0ed5c1f93acc52c3",
		],
	] as const)("matches the reference sampler at %i × %i, Lumi %s", (width, height, lumi, w, h, digest) => {
		const params = { width, height, lumi };
		expect(landmarkSize(params)).toEqual({ width: w, height: h });
		const sample = landmarkSampler(params);
		const input = new Uint8Array(width * height * 4);
		for (let i = 0; i < input.length; i++)
			input[i] = i * 37 + (i >>> 9) * 17 + ((i * i) >>> 7);
		const result = sample?.({ input });
		expect(result?.length).toBe(w * h * 4);
		expect(
			createHash("sha256")
				.update(result ?? new Uint8Array())
				.digest("hex")
		).toBe(digest);
	});
	it("preserves center pixels for unaligned views and repeated reads", () => {
		const input = new Uint8Array(384 * 672 * 4 + 1).subarray(1);
		const sample = landmarkSampler({ width: 384, height: 672, lumi: false });
		input[384 * 4 + 4] = 157;
		input[input.length - 384 * 4 - 5] = 235;
		const out = sample?.({ input });
		expect(out?.[0]).toBe(157);
		expect(out?.at(-1)).toBe(235);
		input.fill(0);
		expect(sample?.({ input }).some(Boolean)).toBe(false);
	});
	it("leaves 1:1 input and large nonintegral blits to the worker", () => {
		expect(
			landmarkSampler({ width: 480, height: 640, lumi: true })
		).toBeUndefined();
		expect(
			landmarkSampler({ width: 1920, height: 1080, lumi: true })
		).toBeUndefined();
		expect(landmarkSize({ width: 1920, height: 1080, lumi: true })).toEqual({
			width: 1137,
			height: 640,
		});
	});
});
