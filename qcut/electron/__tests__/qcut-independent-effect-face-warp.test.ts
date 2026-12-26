import { openFaceProp } from "../qcut-independent-effect/face-prop.js";
import { WARPED_SPRITES } from "../qcut-independent-effect/warped-sprites.js";
import { describe, it, expect, vi, beforeEach } from "vitest";
import {
	hasWarpAssets,
	openFaceWarp,
} from "../qcut-independent-effect/face-warp.js";
import { openFrameWorker } from "../qcut-independent-effect/lumi-session.js";
import { warpAssets } from "../qcut-independent-effect/warp-asset.js";
import { FACE_WARPS } from "../qcut-independent-effect/warp-presets.js";
import { MESH_WIDTH } from "../qcut-independent-effect/warp-grid.js";

vi.mock("../qcut-independent-effect/lumi-session.js", () => ({
	openFrameWorker: vi.fn(),
}));
vi.mock("../qcut-independent-effect/lumi-host.js", () => ({
	lumiBinary: vi.fn(async () => "worker"),
}));
vi.mock("../qcut-independent-effect/warp-asset.js", () => ({
	warpAssets: vi.fn(),
}));
vi.mock("../qcut-independent-effect/seek-stream.js", () => ({
	openTextureSequences: async () => ({
		textures: Array.from({ length: 3 }, () => ({
			width: 8,
			height: 8,
			stream: true,
		})),
		prepare: ({ timing }: { timing: Buffer }) => [timing, Buffer.alloc(3)],
	}),
}));
const field = {
	triangles: new Uint16Array(),
	offsets: new Float32Array(),
	cells: new Uint8Array(),
};
const template = {
	x: Float32Array.of(0, 10),
	y: Float32Array.of(0, 10),
	reference: new Float32Array(),
	organ: field,
	boundary: field,
};
const options = {
	width: 16,
	height: 24,
	values: [0.5],
	signal: new AbortController().signal,
	readFace: async () => null,
};
const frame = { input: new Uint8Array(16 * 24 * 4), seconds: 0, duration: 4 };
describe("local warp material", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		vi.mocked(warpAssets).mockResolvedValue(template);
	});
	it("supplies both meshes before streaming a surface after the sprite textures", async () => {
		const profile = WARPED_SPRITES[0];
		await openFaceProp({ ...options, effectId: profile.effectId });
		const [worker] = vi.mocked(openFrameWorker).mock.calls[0];
		expect(worker.pixels).toHaveLength(4);
		expect(worker.pixels.every((buffer) => buffer.byteLength > 0)).toBe(true);
		expect(worker.material).toMatchObject({
			textures: [
				{ width: 8 },
				{ width: 8 },
				{ width: 8 },
				{ width: MESH_WIDTH * 4, height: MESH_WIDTH * 2, stream: true },
			],
			passes: [
				{ inputs: { original: 0, surface: -4 } },
				{ inputs: { original: 1, surface: -4 } },
				{ inputs: { baseImage: 2, tex0: -1, tex1: -2, tex2: -3 } },
			],
		});
		const chunks = await worker.prepare(frame);
		expect(chunks.at(-2)).toEqual(Buffer.of(1));
		expect(chunks.at(-1)).toHaveLength(2 * MESH_WIDTH * MESH_WIDTH * 16);
	});
	it("requires the verified control and both displacements before opening a worker", async () => {
		const profile = FACE_WARPS[0];
		vi.mocked(warpAssets).mockResolvedValue(null);
		expect(await hasWarpAssets({ profile })).toBe(false);
		await expect(openFaceWarp({ ...options, profile })).rejects.toThrow(
			/invalid face warp assets/
		);
		expect(openFrameWorker).not.toHaveBeenCalled();
	});
	it("opens a bounded surface with initialized stream data even if the first pose is invalid", async () => {
		const profile = FACE_WARPS[0];
		await openFaceWarp({ ...options, profile });
		const [worker] = vi.mocked(openFrameWorker).mock.calls[0];
		expect(worker.material).toMatchObject({
			textures: [{ width: MESH_WIDTH * 4, height: MESH_WIDTH, stream: true }],
		});
		expect(worker.pixels).toHaveLength(2);
		const chunks = await worker.prepare(frame);
		expect(chunks).toHaveLength(3);
		expect(chunks[1]).toEqual(Buffer.of(1));
		expect(chunks[2]).toHaveLength(MESH_WIDTH * MESH_WIDTH * 16);
	});
	it("keeps compression off until its authored ramp and restarts the clock every three seconds", async () => {
		const profile = FACE_WARPS.find((p) => p.compression);
		if (!profile) throw new Error("Missing compression profile");
		await openFaceWarp({ ...options, profile });
		const [worker] = vi.mocked(openFrameWorker).mock.calls[0];
		expect(
			[0, 1 / 3, 0.5, 0.9, 2.99, 3, 3.2, 3.5].map((seconds) =>
				worker.bypass?.({ ...frame, seconds })
			)
		).toEqual([true, true, false, false, false, true, true, false]);
	});
	it("skips neutral strength and missing faces when there is no loss ramp pending", async () => {
		const profile = FACE_WARPS[0];
		await openFaceWarp({ ...options, profile, values: [0] });
		await openFaceWarp({ ...options, profile, faceAbsent: () => true });
		for (const [worker] of vi.mocked(openFrameWorker).mock.calls)
			expect(worker.bypass?.(frame)).toBe(true);
	});
	it("drops work cancelled while reading the tracked face", async () => {
		const profile = FACE_WARPS[0],
			controller = new AbortController();
		await openFaceWarp({
			...options,
			profile,
			signal: controller.signal,
			readFace: async () => {
				controller.abort();
				return null;
			},
		});
		const [worker] = vi.mocked(openFrameWorker).mock.calls[0];
		await expect(worker.prepare(frame)).rejects.toMatchObject({
			name: "AbortError",
		});
	});
});
