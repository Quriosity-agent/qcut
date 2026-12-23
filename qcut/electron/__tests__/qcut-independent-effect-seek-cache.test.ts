// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { openTextureSequences } from "../qcut-independent-effect/seek-stream.js";

const { decode } = vi.hoisted(() => ({
	decode: vi.fn(async (bytes: Buffer) => ({
		width: bytes[0] * 1024,
		height: bytes[0] * 1024,
		index: bytes[1],
	})),
}));
vi.mock("@napi-rs/canvas", () => ({
	loadImage: decode,
	createCanvas: () => {
		const pixel = Buffer.alloc(4);
		return {
			data: () => pixel,
			getContext: () => ({
				clearRect: () => pixel.fill(0),
				drawImage: ({ index }: { index: number }) => pixel.fill(index),
			}),
		};
	},
}));
vi.mock("../qcut-independent-effect/sequence-stream.js", () => ({
	loadVerifiedSequence: async ({ profile }: { profile: { width: number } }) =>
		[0, 1].map((index) => Buffer.from([profile.width / 1024, index])),
}));

describe("decoded sequence cache", () => {
	it.each([
		{ width: 2048, streams: 1, decodes: 2 },
		{ width: 2048, streams: 2, decodes: 6 },
		{ width: 4096, streams: 1, decodes: 4 },
	])("shares a fixed budget with $streams streams at $width px", async ({
		width,
		streams,
		decodes,
	}) => {
		decode.mockClear();
		const controller = new AbortController();
		const strip = {
			directory: "frames",
			prefix: "image",
			frames: 2,
			size: 4,
			sha256: "0".repeat(64),
			width,
			height: width,
		};
		const stream = await openTextureSequences({
			profile: {
				effectId: "example",
				packageHash: "test",
				streams: Array.from({ length: streams }, () => ({
					fps: 1,
					indexed: true,
					strips: [strip],
				})),
			},
			width: 32,
			height: 12,
			signal: controller.signal,
		});
		if (!stream) throw new Error("Missing stream");
		const frame = (seconds: number) =>
			stream.prepare({ seconds, timing: Buffer.alloc(16) });
		const first = await frame(0);
		expect((await frame(1))[2]).toEqual(Buffer.alloc(4, 1));
		expect(await frame(0)).toEqual(first);
		expect(first[2]).toEqual(Buffer.alloc(4));
		expect((await frame(1))[2]).toEqual(Buffer.alloc(4, 1));
		expect(decode).toHaveBeenCalledTimes(decodes);
		controller.abort();
		await expect(frame(0)).rejects.toThrow();
	});
});
