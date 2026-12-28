import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
	segmentLayout,
	segmentPaths,
	openSegmentStream,
} from "../qcut-independent-effect/segment-stream.js";

const mock = vi.hoisted(() => ({
	acquire: vi.fn(),
	read: vi.fn(),
	close: vi.fn(),
	abort: vi.fn(),
	missing: "",
	wrongSize: "",
	noPython: false,
	generation: 1,
}));
vi.mock("../model-manager/paths.js", () => ({
	managedFeaturePath: ({ feature }: { feature: string }) =>
		join("/managed", feature),
}));
vi.mock("../qcut-independent-filter/skin-provider.js", () => ({
	filterExecutionPaths: () => ({ python: "/bin/python" }),
}));
vi.mock("../qcut-independent-effect/landmark-pool.js", () => ({
	createTrackerPool: () => ({ acquireLandmarks: mock.acquire }),
}));
vi.mock("../qcut-independent-effect/tracker-paths.js", () => ({
	trackerScript: () => "/app/worker.py",
	trackerFiles: ({ feature }: { feature: string }) =>
		(feature === "filter-scenes"
			? ["portrait-v15.onnx", "portrait-v15-fc.f32", "unused.onnx"]
			: [
					"effect-normal-v1.onnx",
					"effect-light-depth-v1.onnx",
					"effect-human-parsing-v1.npz",
					"effect-hair-skin-v1.npz",
				]
		).map((name) => ({ name, bytes: 13 })),
	visionFileIdentity: ({ file }: { file: string }) =>
		file.endsWith(".dylib") ? file + mock.generation : file,
}));
vi.mock("node:fs", () => ({
	constants: { X_OK: 1 },
	accessSync: () => {
		if (mock.noPython) throw new Error("not executable");
	},
	lstatSync: (file: string) => ({
		isDirectory: () => file !== mock.missing,
		isFile: () => file !== mock.missing,
		size: file === mock.wrongSize ? 12 : 13,
	}),
}));

const portrait = { width: 1080, height: 1920 };
const flowLibrary = "/app/bin/qcut-effect-flow.dylib";

beforeEach(() => {
	vi.clearAllMocks();
	mock.missing = "";
	mock.wrongSize = "";
	mock.noPython = false;
	mock.generation = 1;
	mock.acquire.mockReturnValue({
		read: mock.read,
		abort: mock.abort,
		close: mock.close,
	});
});
describe("feature texture streams", () => {
	it("mirrors the native tile rounding and the stride of the parsing network", () => {
		for (const [mode, width, height] of [
			["parsing", 64, 112],
			["hair", 128, 224],
			["hair-compact", 128, 224],
			["light-depth", 224, 384],
			["light-normal", 224, 416],
		] as const) {
			expect(segmentLayout({ ...portrait, mode })).toEqual({
				width,
				height,
				stream: true,
			});
			expect(segmentLayout({ width: 1920, height: 1080, mode })).toEqual({
				width: height,
				height: width,
				stream: true,
			});
		}
		expect(
			segmentLayout({ width: 1920, height: 1080, mode: "scene-normal" })
		).toEqual({ width: 128, height: 224, stream: true });
		expect(segmentLayout({ width: 3, height: 4, mode: "parsing" }).width).toBe(
			88
		);
		expect(segmentLayout({ width: 1, height: 4096, mode: "hair" }).height).toBe(
			256
		);
		for (const width of [0, -1, 1.5, 1081, Infinity, Number.NaN]) {
			expect(() =>
				segmentLayout({ width, height: 1920, mode: "light-normal" })
			).toThrow(RangeError);
		}
	});
	it("requires both silhouette artifacts only when surface normals consume them", () => {
		const mode = "light-normal";
		const files = ["portrait-v15.onnx", "portrait-v15-fc.f32"].map((file) =>
			join("/managed", "filter-scenes", file)
		);
		expect(segmentPaths({ mode })?.silhouette?.files).toEqual(files);
		for (const file of files) {
			mock.wrongSize = file;
			expect(segmentPaths({ mode })).toBeUndefined();
			expect(segmentPaths({ mode: "light-depth" })).toBeDefined();
		}
		mock.wrongSize = "";
		expect(segmentPaths({ mode: "hair-compact" })).toBeDefined();
		mock.missing = join(
			"/managed",
			"effect-portrait",
			"effect-hair-skin-v1.npz"
		);
		expect(segmentPaths({ mode: "hair-compact" })).toBeUndefined();
		mock.noPython = true;
		expect(() =>
			openSegmentStream({
				...portrait,
				mode: "parsing",
				signal: new AbortController().signal,
			})
		).toThrow(/Local Models/);
		expect(mock.acquire).not.toHaveBeenCalled();
	});
	it("includes the application helper in the pool key and passes an isolated matte root", () => {
		const signal = new AbortController().signal;
		const open = () =>
			openSegmentStream({
				...portrait,
				mode: "light-normal",
				signal,
				flowLibrary,
			});
		open().close();
		mock.generation++;
		open().close();
		const [first, second] = mock.acquire.mock.calls;
		expect(first[0]).toMatchObject({
			signal,
			args: [
				"-B",
				"/app/worker.py",
				"light-normal",
				join("/managed", "effect-portrait"),
				"1080",
				"1920",
				join("/managed", "filter-scenes"),
				"--lighting-flow",
				flowLibrary,
			],
			packetSize: 224 * 416 * 4,
		});
		expect(first[0].key).not.toEqual(second[0].key);
		expect(mock.close).toHaveBeenCalledTimes(2);
		expect(() =>
			openSegmentStream({ ...portrait, mode: "parsing", signal, flowLibrary })
		).toThrow(/Unexpected/);
		expect(mock.acquire).toHaveBeenCalledTimes(2);
	});
	it("keeps packet sizes separate from inputs and retires failed reads", async () => {
		const signal = new AbortController().signal;
		const make = () =>
			openSegmentStream({ width: 3, height: 4, mode: "parsing", signal });
		const input = new Uint8Array(3 * 4 * 4);
		const packet = Buffer.alloc(88 * 112 * 4);
		mock.read
			.mockResolvedValueOnce(packet)
			.mockRejectedValueOnce(new Error("cancelled"));
		const first = make();
		expect(mock.acquire).toHaveBeenCalledWith(
			expect.objectContaining({ packetSize: packet.byteLength, signal })
		);
		await expect(first.prepare({ input })).resolves.toBe(packet);
		await expect(first.prepare({ input })).rejects.toThrow("cancelled");
		await expect(make().prepare({ input: input.subarray(1) })).rejects.toThrow(
			"frame length"
		);
		expect(mock.read).toHaveBeenCalledTimes(2);
		expect(mock.abort).toHaveBeenCalledTimes(2);
	});
});
