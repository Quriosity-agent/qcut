// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import {
	hasTextureSequences,
	openTextureSequences,
} from "../qcut-independent-effect/seek-stream.js";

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
const { verify, installed } = vi.hoisted(() => ({
	installed: vi.fn(async () => true),
	verify: vi.fn(async ({ profile }: { profile: { width: number } }) =>
		[0, 1].map((index) => Buffer.from([profile.width / 1024, index]))
	),
}));
vi.mock("../jianying-effect/catalog.js", () => ({
	qcutManagedEffectPackageRoot: () => "/cache",
}));
vi.mock("../qcut-independent-effect/sequence-stream.js", () => ({
	loadVerifiedSequence: verify,
	isSequenceInstalled: installed,
}));
function fixture({ width = 1024 } = {}) {
	const strip = {
		directory: "frames",
		prefix: "image",
		frames: 2,
		size: 4,
		sha256: "0".repeat(64),
		width,
		height: width,
	};
	return { fps: 1, indexed: true, strips: [strip] };
}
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
		const source = fixture({ width });
		verify.mockClear();
		const stream = await openTextureSequences({
			profile: {
				effectId: "example",
				packageHash: "test",
				streams: Array.from({ length: streams }, () => ({
					...source,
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
		expect(verify).toHaveBeenCalledTimes(1);
		expect(decode).toHaveBeenCalledTimes(decodes);
		controller.abort();
		await expect(frame(0)).rejects.toThrow();
	});

	it("verifies a repeated strip once, keeping cursors independent across offsets and failed decodes", async () => {
		const source = fixture();
		const profile = {
			effectId: "example",
			packageHash: "test",
			streams: [source, source, source],
		};
		vi.clearAllMocks();
		expect(await hasTextureSequences({ profile })).toBe(true);
		expect(installed).toHaveBeenCalledTimes(1);
		const open = () =>
			openTextureSequences({
				profile,
				width: 480,
				height: 640,
				signal: new AbortController().signal,
			});
		const stream = await open();
		if (!stream) throw new Error("Missing stream");
		expect(verify).toHaveBeenCalledTimes(1);
		const frame = ({ indices }: { indices: number[] }) =>
			stream.prepare({ indices, seconds: 0, timing: Buffer.alloc(0) });
		expect(
			(await frame({ indices: [0, 0, 0] })).slice(1).map((x) => x[0])
		).toEqual([1, 0, 1, 0, 1, 0]);
		expect(decode).toHaveBeenCalledTimes(1);
		decode.mockRejectedValueOnce(new Error("bad png"));
		await expect(frame({ indices: [1, 0, 1] })).rejects.toThrow("bad png");
		expect(
			(await frame({ indices: [1, 0, 1] })).slice(1).map((x) => x[0])
		).toEqual([1, 1, 0, 1, 1]);
		expect(
			(await frame({ indices: [0, 1, 1] })).slice(1).map((x) => x[0])
		).toEqual([1, 0, 1, 1, 0]);
		expect(decode).toHaveBeenCalledTimes(3);
		await open();
		expect(verify).toHaveBeenCalledTimes(2);
	});
	it("does not share verification across distinct strip descriptors", async () => {
		verify.mockClear();
		const profile = {
			effectId: "example",
			packageHash: "test",
			streams: [fixture(), fixture()],
		};
		await openTextureSequences({
			profile,
			width: 480,
			height: 640,
			signal: new AbortController().signal,
		});
		expect(verify).toHaveBeenCalledTimes(2);
	});
});
