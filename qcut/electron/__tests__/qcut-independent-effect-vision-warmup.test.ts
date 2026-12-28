import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	claimPortraitWorker,
	prepareCatalogVision,
	prepareVision,
} from "../qcut-independent-effect/vision-warmup.js";

const mocks = vi.hoisted(() => ({
	prepare: vi.fn(),
	pose: vi.fn(),
	start: vi.fn(() => ({
		failed: false,
		dispose: vi.fn(async () => {}),
		setIdle: vi.fn(),
	})),
	files: vi.fn(() => ["original"]),
}));
vi.mock("../qcut-independent-effect/effect-pose.js", () => ({
	preparePose: mocks.pose,
}));
vi.mock(
	import("../qcut-independent-effect/effect-landmarks.js"),
	async (importOriginal) => ({
		...(await importOriginal()),
		prepareLandmarks: mocks.prepare,
		visionFileIdentity: ({ file }: { file: string }) => file,
	})
);
vi.mock("../qcut-independent-effect/lumi-host.js", () => ({
	faceCameraLibrary: async () => "camera",
}));
vi.mock("../qcut-independent-filter/independent-skin-mask.js", () => ({
	portraitWorkerFiles: mocks.files,
	startSkinWorker: mocks.start,
}));
const request = { face: true, portrait: true };

describe("editor vision preparation", () => {
	it("warms the base detector only for an isolated spin camera", async () => {
		const spin = "7399495847743851791";
		await prepareCatalogVision({ available: new Set([spin]) });
		expect(mocks.prepare).toHaveBeenCalledWith({ baseAlignment: true });
		await prepareCatalogVision({
			available: new Set([spin, "7399498793206418723"]),
		});
		expect(mocks.prepare).toHaveBeenLastCalledWith({ cameraLibrary: "camera" });
	});

	it("selects video alignment only for compatible face panels", async () => {
		const blur = "7399499255695625507";
		const laughter = "7395461337326947584";
		const mosaic = "7399498619201654051";
		await prepareCatalogVision({ available: new Set([mosaic]) });
		expect(mocks.prepare).toHaveBeenCalledWith({ baseAlignment: "regions" });
		await prepareCatalogVision({ available: new Set([blur, laughter]) });
		expect(mocks.prepare).toHaveBeenLastCalledWith({
			cameraLibrary: "camera",
			baseAlignment: "projected",
		});
		await prepareCatalogVision({ available: new Set([mosaic, laughter]) });
		expect(mocks.prepare).toHaveBeenLastCalledWith({ cameraLibrary: "camera" });
	});
	it("warms body and portrait for wings, including the camera only for dual trackers", async () => {
		await prepareCatalogVision({ available: new Set(["7399498424015392052"]) });
		expect(mocks.pose).toHaveBeenCalledOnce();
		expect(mocks.start).toHaveBeenCalledOnce();
		expect(mocks.prepare).not.toHaveBeenCalled();
		await prepareCatalogVision({ available: new Set(["7399498793206418723"]) });
		expect(mocks.pose).toHaveBeenCalledTimes(2);
		expect(mocks.prepare).toHaveBeenCalledOnce();
	});
	beforeEach(() => {
		vi.useFakeTimers();
		vi.clearAllMocks();
	});
	afterEach(() => {
		vi.runOnlyPendingTimers();
		vi.useRealTimers();
	});
	it("does no speculative work without eligible effects", async () => {
		await prepareCatalogVision({ available: new Set(["unknown"]) });
		expect(mocks.prepare).not.toHaveBeenCalled();
		expect(mocks.start).not.toHaveBeenCalled();
	});
	it("prepares the 360 px mask alone when only a portrait outline is available", async () => {
		await prepareCatalogVision({ available: new Set(["7399492162745896226"]) });
		expect(mocks.start).not.toHaveBeenCalled();
		await prepareCatalogVision({ available: new Set(["7399493259246046498"]) });
		expect(mocks.prepare).not.toHaveBeenCalled();
		expect(mocks.start).toHaveBeenCalledOnce();
		expect(claimPortraitWorker()).toBeDefined();
	});
	it("distinguishes a compact portrait from a full-resolution caption", async () => {
		await prepareCatalogVision({ available: new Set(["7395460843107798324"]) });
		expect(mocks.prepare).toHaveBeenCalledOnce();
		expect(mocks.start).not.toHaveBeenCalled();
		await prepareCatalogVision({ available: new Set(["7395461044673481999"]) });
		expect(mocks.start).toHaveBeenCalledOnce();
		expect(claimPortraitWorker()).toBeDefined();
	});
	it("arms both workers only for available face and matte profiles", async () => {
		await prepareCatalogVision({ available: new Set(["7395461451542007080"]) });
		expect(mocks.prepare).toHaveBeenCalledWith({ cameraLibrary: "camera" });
		expect(mocks.start).not.toHaveBeenCalled();
		const catalog = { available: new Set(["7395461447293160756"]) };
		await prepareCatalogVision(catalog);
		await prepareCatalogVision(catalog);
		expect(mocks.start).toHaveBeenCalledTimes(1);
		expect(mocks.start).toHaveBeenCalledWith({
			backend: "portrait-effect",
			short: 360,
		});
		const claimed = claimPortraitWorker();
		expect(claimed).toBeDefined();
		expect(claimed?.setIdle).toHaveBeenNthCalledWith(1, { idle: true });
		expect(claimed?.setIdle).toHaveBeenNthCalledWith(2, { idle: false });
		expect(claimPortraitWorker()).toBeUndefined();
		vi.advanceTimersByTime(10_001);
		expect(claimed?.dispose).not.toHaveBeenCalled();
	});
	it("releases unused workers, rejects stale or failed ones and never reuses a consumed mask", async () => {
		await prepareVision(request);
		vi.advanceTimersByTime(10_001);
		expect(claimPortraitWorker()).toBeUndefined();
		await prepareVision(request);
		mocks.files.mockReturnValueOnce(["new"]);
		expect(claimPortraitWorker()).toBeUndefined();
		await prepareVision(request);
		mocks.start.mock.results[2].value.failed = true;
		expect(claimPortraitWorker()).toBeUndefined();
		for (const worker of mocks.start.mock.results)
			expect(worker.value.dispose).toHaveBeenCalledOnce();
	});
	it("leaves face capture available if preparing a matte fails", async () => {
		mocks.files.mockImplementationOnce(() => {
			throw new Error("model not installed");
		});
		await prepareVision(request);
		expect(mocks.prepare).toHaveBeenCalledOnce();
		expect(claimPortraitWorker()).toBeUndefined();
	});
});
