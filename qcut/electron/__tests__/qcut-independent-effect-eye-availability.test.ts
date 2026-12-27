import { beforeEach, describe, expect, it, vi } from "vitest";
import { availableFaceProps } from "../qcut-independent-effect/face-prop.js";
import { EYE_PROFILES } from "../qcut-independent-effect/eye-presets.js";

const runtime = vi.hoisted(() => ({
	camera: vi.fn(() => true),
	detail: vi.fn(() => true),
	files: vi.fn(async () => true),
	sequences: vi.fn(async () => true),
}));
vi.mock("../qcut-independent-effect/effect-landmarks.js", async (original) => ({
	...(await original<
		typeof import("../qcut-independent-effect/effect-landmarks.js")
	>()),
	landmarkPaths: () => undefined,
	hasSceneCamera: runtime.camera,
}));
vi.mock("../qcut-independent-effect/focus-stream.js", () => ({
	focusPaths: runtime.detail,
}));
vi.mock("../qcut-independent-effect/eye-material.js", () => ({
	eyeAssets: runtime.files,
}));
vi.mock("../qcut-independent-effect/seek-stream.js", () => ({
	hasTextureSequences: runtime.sequences,
}));

const targets = EYE_PROFILES.filter(
	(p) => p.layout === "glow" || p.layout === "laser" || p.layout === "electric"
);
const effectIds = new Set(targets.map((p) => p.effectId));
const available = () => availableFaceProps({ effectIds });
const stills = new Set(
	targets.filter((p) => !p.streams.length).map((p) => p.effectId)
);

describe("eye effect discovery", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		runtime.camera.mockReturnValue(true);
		runtime.detail.mockReturnValue(true);
		runtime.files.mockResolvedValue(true);
		runtime.sequences.mockResolvedValue(true);
	});
	it("checks calibration even when a laser material has no image sequence", async () => {
		runtime.camera.mockReturnValue(false);
		const glow = targets.find((p) => p.layout === "glow");
		expect(glow).toBeDefined();
		expect(await available()).toEqual(new Set([glow?.effectId]));
		expect(runtime.camera).toHaveBeenCalledTimes(1);
		expect(runtime.sequences).not.toHaveBeenCalled();
	});
	it("checks sequences only for the electric material and refreshes availability after installation", async () => {
		expect(stills.size).toBe(3);
		expect(effectIds.size).toBe(4);
		runtime.sequences.mockResolvedValueOnce(false);
		expect(await available()).toEqual(stills);
		expect(runtime.sequences).toHaveBeenCalledExactlyOnceWith({
			profile: expect.objectContaining({ layout: "electric" }),
		});
		expect(await available()).toEqual(effectIds);
	});
	it("requires the eye surface before opening packages", async () => {
		runtime.detail.mockReturnValue(false);
		expect(await available()).toEqual(new Set());
		expect(runtime.detail).toHaveBeenCalledWith({ detail: true, eyes: true });
		expect(runtime.files).not.toHaveBeenCalled();
	});
	it("keeps missing materials out of the editor and CLI catalogs", async () => {
		runtime.files.mockResolvedValue(false);
		expect(await available()).toEqual(new Set());
		expect(runtime.camera).not.toHaveBeenCalled();
		expect(runtime.sequences).not.toHaveBeenCalled();
	});
});
