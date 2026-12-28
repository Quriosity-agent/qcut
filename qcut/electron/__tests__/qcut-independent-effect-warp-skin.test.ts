import { beforeEach, describe, expect, it, vi } from "vitest";
import { cameraSkinBackend } from "../qcut-independent-effect/camera-skin.js";
import {
	hasWarpAssets,
	openFaceWarp,
} from "../qcut-independent-effect/face-warp.js";
import { openFrameWorker } from "../qcut-independent-effect/lumi-session.js";
import { readEffectAsset } from "../qcut-independent-effect/texture-asset.js";
import { FACE_WARPS } from "../qcut-independent-effect/warp-presets.js";

const { render, dispose, close } = vi.hoisted(() => ({
	render: vi.fn(async () => Buffer.of(0, 0, 0, 88)),
	dispose: vi.fn(async () => {}),
	close: vi.fn(async () => {}),
}));
vi.mock("../qcut-independent-effect/camera-skin.js", () => ({
	cameraSkinBackend: vi.fn(),
}));
vi.mock("../qcut-independent-effect/portrait-skin-plane.js", () => ({
	createSkinPlane: () => ({
		texture: { width: 1, height: 1, stream: true },
		prepare: render,
		close: dispose,
	}),
}));
vi.mock("../qcut-independent-effect/texture-asset.js", () => ({
	readEffectAsset: vi.fn(),
	decodeEffectImage: async () => Buffer.of(5),
}));
vi.mock("../qcut-independent-effect/lumi-host.js", () => ({
	lumiBinary: async () => "worker",
}));
vi.mock("../qcut-independent-effect/lumi-session.js", () => ({
	openFrameWorker: vi.fn(() => ({ close })),
}));
vi.mock("../qcut-independent-effect/warp-asset.js", () => ({
	warpAssets: async () => {
		const field = {
			triangles: new Uint16Array(),
			offsets: new Float32Array(),
			cells: new Uint8Array(),
		};
		return {
			x: Float32Array.of(0, 10),
			y: Float32Array.of(0, 10),
			reference: new Float32Array(),
			organ: field,
			boundary: field,
		};
	},
}));

function options() {
	const profile = FACE_WARPS.find(
		({ effectId }) => effectId === "7554354777866505497"
	);
	if (!profile) throw new Error("Missing skin warp.");
	return {
		profile,
		width: 16,
		height: 24,
		signal: new AbortController().signal,
		values: [0.5],
		readFace: async () => null,
		faceAbsent: () => true,
	};
}
const frame = { seconds: 0, duration: 4, input: new Uint8Array(16 * 24 * 4) };
describe("Skin tone before face deformation", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		vi.mocked(cameraSkinBackend).mockReturnValue("cpu");
		vi.mocked(readEffectAsset).mockResolvedValue(Buffer.of(1));
	});
	it("requires the independent skin backend and authenticated color table", async () => {
		const params = options();
		vi.mocked(cameraSkinBackend).mockReturnValueOnce(undefined);
		expect(await hasWarpAssets(params)).toBe(false);
		expect(readEffectAsset).not.toHaveBeenCalled();
		vi.mocked(readEffectAsset).mockResolvedValueOnce(null);
		expect(await hasWarpAssets(params)).toBe(false);
		expect(await hasWarpAssets(params)).toBe(true);
		expect(readEffectAsset).toHaveBeenCalledWith(
			expect.objectContaining({
				segments: ["AmazingFeature", "resource", "images", "hese.jpg"],
				size: 116027,
				sha256: params.profile.skin?.sha256,
			})
		);
	});
	it("retains the skin stream when the tracker loses a face and closes both workers", async () => {
		const session = await openFaceWarp(options());
		const [worker] = vi.mocked(openFrameWorker).mock.calls[0];
		expect(worker.bypass?.(frame)).toBe(false);
		expect(worker.material).toMatchObject({
			textures: [
				{ stream: true },
				{ width: 1, stream: true },
				{ width: 512, height: 512 },
			],
		});
		expect(worker.pixels[0]).toEqual(Buffer.of(5));
		const streams = await worker.prepare(frame);
		expect(streams.slice(-2)).toEqual([Buffer.of(1), Buffer.of(0, 0, 0, 88)]);
		await Promise.all([session.close(), session.close()]);
		expect(close).toHaveBeenCalledOnce();
		expect(dispose).toHaveBeenCalledOnce();
	});
	it("bypasses both passes at zero strength", async () => {
		await openFaceWarp({ ...options(), values: [0] });
		const [worker] = vi.mocked(openFrameWorker).mock.calls[0];
		expect(worker.bypass?.(frame)).toBe(true);
		expect(render).not.toHaveBeenCalled();
	});
});
