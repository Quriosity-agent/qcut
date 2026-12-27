import {
	mkdirSync,
	mkdtempSync,
	renameSync,
	rmSync,
	symlinkSync,
	truncateSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { artifactName } from "../model-manager/cache.js";
import { packEntries } from "../model-manager/manager.js";
import { managedFeaturePath } from "../model-manager/paths.js";
import {
	decodePanelFaces,
	landmarkPaths,
	prepareLandmarks,
	startLandmarks,
} from "../qcut-independent-effect/effect-landmarks.js";

const pool = vi.hoisted(() => ({
	acquireLandmarks: vi.fn().mockReturnValue({ close: vi.fn() }),
	primeLandmarks: vi.fn(),
}));
vi.mock("../qcut-independent-effect/landmark-pool.js", () => pool);

let cache: string;
let base: string;
let models: string;
function stub({ file, bytes }: { file: string; bytes: number }) {
	writeFileSync(file, "");
	truncateSync(file, bytes);
}

function install() {
	mkdirSync(models, { recursive: true });
	for (const entry of packEntries({ feature: "effect-face" })) {
		stub({ file: join(models, artifactName({ entry })), bytes: entry.bytes });
	}
}
beforeEach(() => {
	cache = mkdtempSync(join(tmpdir(), "effect-models-"));
	vi.stubEnv("QCUT_MODEL_CACHE", cache);
	vi.stubEnv("QCUT_INDEPENDENT_BEAUTY_RUNTIME", cache);
	vi.stubEnv("QCUT_INDEPENDENT_BEAUTY_PYTHON", process.execPath);
	base = join(cache, "research");
	mkdirSync(base);
	for (const [name, bytes] of Object.entries({
		"body-face-video-policy-v1.json": 752,
		"face-detector-dynamic.onnx": 1749659,
		"face-align-120.onnx": 2460958,
		"face-align-160.onnx": 2451456,
		"alignment-assets-v1.npz": 2286,
	})) {
		stub({ file: join(base, name), bytes });
	}
	models = managedFeaturePath({ feature: "effect-face" });
});
afterEach(() => {
	vi.unstubAllEnvs();
	vi.clearAllMocks();
	rmSync(cache, { recursive: true, force: true });
});

describe("managed effect face models", () => {
	it("keeps an unmodified base runtime and switches reservations when a pack arrives", () => {
		expect(landmarkPaths()).toMatchObject({ root: base });
		prepareLandmarks({});
		const [legacy] = pool.primeLandmarks.mock.calls[0];
		expect(legacy.args).not.toContain("--effect-models");
		install();
		expect(landmarkPaths()).toMatchObject({ root: base, faceRoot: models });
		prepareLandmarks({});
		const [installed] = pool.primeLandmarks.mock.calls[1];
		expect(installed.args).toContain("--face-camera");
		expect(installed.args[installed.args.indexOf("--effect-models") + 1]).toBe(
			models
		);
		expect(installed.key).not.toBe(legacy.key);
		const file = join(models, "effect-face-track-120.onnx");
		renameSync(file, file + ".old");
		install();
		prepareLandmarks({});
		expect(pool.primeLandmarks.mock.calls[2][0].key).not.toBe(installed.key);
	});

	it.each([
		false,
		true,
	])("uses managed capture for landmarksOnly=%s", (landmarksOnly) => {
		install();
		startLandmarks({
			width: 2,
			height: 2,
			signal: new AbortController().signal,
			landmarksOnly,
		});
		const [call] = pool.acquireLandmarks.mock.calls[0];
		expect(call.args).toContain("--effect-models");
		expect(call.args[call.args.indexOf("--effect-models") + 1]).toBe(models);
		expect(call.args.includes("--face-camera")).toBe(!landmarksOnly);
		expect(call.packetSize).toBe(landmarksOnly ? 864 : 912);
		expect(call.capture.layout[4]).toBe(landmarksOnly ? 16 : 0);
	});

	it("keeps the base detector in a separate worker when specialized models are installed", () => {
		expect(landmarkPaths({ baseAlignment: true })).toBeUndefined();
		install();
		prepareLandmarks({});
		prepareLandmarks({ baseAlignment: true });
		const [regular, baseWorker] = pool.primeLandmarks.mock.calls.map(
			([call]) => call
		);
		expect(baseWorker.key).not.toBe(regular.key);
		expect(baseWorker.args).toContain("--base-alignment");
		expect(baseWorker.args).toContain("--effect-models");
		expect(baseWorker.args).toContain(models);
		startLandmarks({
			width: 320,
			height: 426,
			signal: new AbortController().signal,
			initialFrame: "timeline",
			baseAlignment: true,
			landmarksOnly: true,
			multiFace: true,
			continuousDetection: true,
		});
		const [call] = pool.acquireLandmarks.mock.calls[0];
		expect(call.capture.key).toBe(baseWorker.key);
		expect(call.args).toContain("--base-alignment");
		expect(call.args).not.toContain("--face-camera");
		expect(call.capture.layout[4]).toBe(29);
		expect(call.packetSize).toBe(1728);
	});

	it("reserves an independent video-aligned camera without leaking it to regular face effects", () => {
		expect(landmarkPaths({ baseAlignment: "projected" })).toBeUndefined();
		install();
		prepareLandmarks({});
		prepareLandmarks({ baseAlignment: true });
		prepareLandmarks({ baseAlignment: "projected" });
		const [regular, baseOnly, projected] = pool.primeLandmarks.mock.calls.map(
			([call]) => call
		);
		expect(new Set([regular.key, baseOnly.key, projected.key]).size).toBe(3);
		expect(regular.args).not.toContain("--panel-alignment");
		expect(projected.args).toEqual(
			expect.arrayContaining([
				"--await-layout",
				"--panel-alignment",
				"--effect-models",
				models,
				"--face-camera",
			])
		);
		expect(projected.args).not.toContain("--base-alignment");
		startLandmarks({
			width: 48,
			height: 64,
			initialFrame: "timeline",
			signal: new AbortController().signal,
			lumi: true,
			multiFace: true,
			baseAlignment: "projected",
		});
		const [call] = pool.acquireLandmarks.mock.calls[0];
		expect(call.capture.key).toBe(projected.key);
		expect(call.args).toContain("--panel-alignment");
		expect(call.capture.layout[4]).toBe(11);
		expect(call.packetSize).toBe(4560);
		startLandmarks({
			width: 48,
			height: 64,
			initialFrame: "timeline",
			signal: new AbortController().signal,
			lumi: true,
			multiFace: true,
			baseAlignment: "regions",
			landmarksOnly: true,
		});
		const [regions] = pool.acquireLandmarks.mock.calls[1];
		expect(regions.packetSize).toBe(4320);
		expect(regions.capture.key).not.toBe(projected.key);
		expect(regions.args).toContain("--panel-alignment");
		expect(regions.args).not.toContain("--face-camera");
	});
	it("allows the compact vertical scene only with managed continuous paired tracking", () => {
		install();
		const config = {
			width: 48,
			height: 64,
			signal: new AbortController().signal,
			initialFrame: "timeline",
			continuousDetection: true,
			sceneCamera: "vertical",
			multiFace: true,
			lumi: false,
		} as const;
		for (const other of [
			{ landmarksOnly: true },
			{ multiFace: false },
			{ continuousDetection: false },
			{ trackIds: true },
			{ sceneCamera: "sprite" },
			{ sceneCamera: "portrait" },
			{ initialFrame: "native" },
		] as const) {
			expect(() => startLandmarks({ ...config, ...other })).toThrow(
				"calibrated timeline"
			);
		}
		expect(pool.acquireLandmarks).not.toHaveBeenCalled();
		startLandmarks(config);
		const [call] = pool.acquireLandmarks.mock.calls[0];
		expect(call.packetSize).toBe(1824);
		expect(call.capture.layout[4]).toBe(0x8d);
		expect(call.args).toEqual(
			expect.arrayContaining([
				"--scene-camera",
				"vertical",
				"--multi-face",
				"--continuous-detection",
				"--effect-models",
				models,
			])
		);
		expect(call.args).not.toContain("--lumi-face");
	});
	it("validates the fixed panel width, empty slots, gaps and pose payloads", () => {
		const bytes = Buffer.alloc(5 * 864);
		const decode = () => decodePanelFaces({ bytes, projected: false });
		expect(decode()).toBeNull();
		expect(() => decodePanelFaces({ bytes, projected: true })).toThrow(
			"packet size"
		);
		bytes.writeFloatLE(1, 864);
		expect(decode).toThrow("order");
		bytes.writeFloatLE(1);
		expect(decode()?.peers).toHaveLength(1);
		bytes.writeFloatLE(Number.NaN, 868);
		expect(decode).toThrow("face pose");
	});
	it("rejects incompatible camera layouts before starting a worker", () => {
		install();
		const config = {
			width: 48,
			height: 64,
			initialFrame: "timeline",
			signal: new AbortController().signal,
			lumi: true,
			multiFace: true,
			baseAlignment: "projected",
		} as const;
		for (const other of [
			{ landmarksOnly: true },
			{ lumi: false },
			{ multiFace: false },
			{ initialFrame: "native" },
		] as const) {
			expect(() => startLandmarks({ ...config, ...other })).toThrow(
				"untagged timeline"
			);
		}
		expect(pool.acquireLandmarks).not.toHaveBeenCalled();
	});
	it("rejects a partial or damaged pack even if that file exists in the old runtime", () => {
		install();
		const name = "effect-face-partial-120.onnx";
		const file = join(models, name);
		renameSync(file, join(base, name));
		expect(landmarkPaths()).toBeUndefined();
		stub({ file, bytes: 1 });
		expect(landmarkPaths()).toBeUndefined();
		prepareLandmarks({});
		expect(pool.primeLandmarks).not.toHaveBeenCalled();
	});

	it.skipIf(process.platform === "win32")(
		"rejects linked calibration and pack directories",
		() => {
			install();
			const calibration = join(models, "effect-face-camera-v1.npz");
			renameSync(calibration, calibration + ".other");
			symlinkSync(calibration + ".other", calibration);
			expect(landmarkPaths()).toBeUndefined();
			rmSync(calibration);
			renameSync(calibration + ".other", calibration);
			renameSync(models, models + ".other");
			symlinkSync(models + ".other", models, "dir");
			expect(landmarkPaths()).toBeUndefined();
		}
	);
});
