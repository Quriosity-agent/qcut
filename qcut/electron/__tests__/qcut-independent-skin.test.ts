// @vitest-environment node
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { afterEach, describe, expect, it, vi } from "vitest";
import { spawn } from "node:child_process";
import {
	decodeMaskHeader,
	startSkinWorker,
} from "../qcut-independent-filter/independent-skin-mask.js";
import * as profiles from "../qcut-independent-filter/skin-profile.js";

vi.mock("node:child_process", async (importOriginal) => ({
	...(await importOriginal<typeof import("node:child_process")>()),
	spawn: vi.fn(),
}));

const frame = {
	width: 2,
	height: 1,
	rgba: new Uint8Array([10, 20, 30, 255, 40, 50, 60, 255]),
};
const paths = {
	python: "/private/python",
	runtime: "/private/models",
	script: "/app/filter_skin_worker.py",
};
function header({ width = 128, height = 128 } = {}) {
	const b = Buffer.alloc(8);
	b.writeUInt32LE(width);
	b.writeUInt32LE(height, 4);
	return b;
}
function harness({
	timeoutMs,
	backend,
}: {
	timeoutMs?: number;
	backend?: "cpu" | "coreml" | "v50" | "portrait-effect";
} = {}) {
	const child = Object.assign(new EventEmitter(), {
		stdin: new PassThrough(),
		stdout: new PassThrough(),
		stderr: new PassThrough(),
		exitCode: null,
		killed: false,
		kill: vi.fn(() => {
			child.killed = true;
			queueMicrotask(() => child.emit("close"));
			return true;
		}),
	});
	vi.mocked(spawn).mockReturnValueOnce(
		child as unknown as ReturnType<typeof spawn>
	);
	const worker = startSkinWorker({
		short: backend === "v50" || backend === "portrait-effect" ? 360 : 128,
		paths,
		timeoutMs,
		backend,
	});
	return { child, worker };
}
afterEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllEnvs();
	vi.clearAllMocks();
	vi.useRealTimers();
});
describe("independent skin model inputs", () => {
	it("requests the dedicated portrait effect profile only with a 360 blit", async () => {
		const backend = "portrait-effect";
		expect(() => startSkinWorker({ paths, backend, short: 192 })).toThrow(
			/360/
		);
		expect(spawn).not.toHaveBeenCalled();
		const { worker } = harness({ backend });
		try {
			const args = vi.mocked(spawn).mock.calls[0][1];
			expect(args).toEqual([
				"-B",
				"-s",
				paths.script,
				"360",
				expect.stringContaining("filter-scenes"),
				backend,
			]);
		} finally {
			await worker.dispose();
		}
	});

	it("rejects only the unsupported v5.0 frame and accepts the next pinned frame", async () => {
		vi.stubEnv("QCUT_FILTER_SKIN_BACKEND", "independent");
		vi.spyOn(profiles, "configuredV50Root").mockReturnValue("/v50");
		const { worker, child } = harness({ backend: "v50" });
		try {
			const unsupported = worker.render({
				width: 128,
				height: 128,
				rgba: new Uint8Array(128 * 128 * 4),
			});
			child.stdout.write(Buffer.alloc(4));
			child.stdout.write(Buffer.alloc(4));
			await expect(unsupported).rejects.toThrow("v5.0 frame aspect ratio");
			expect(worker.failed).toBe(false);
			const next = worker.render({
				width: 224,
				height: 128,
				rgba: new Uint8Array(224 * 128 * 4),
			});
			child.stdout.write(
				Buffer.concat([header({ width: 224 }), Buffer.alloc(224 * 128)])
			);
			await expect(next).resolves.toMatchObject({ width: 224, height: 128 });
			const invalid = worker.render(frame);
			child.stdout.write(header());
			await expect(invalid).rejects.toThrow(
				"Invalid v5.0 skin mask dimensions"
			);
			expect(worker.failed).toBe(true);
		} finally {
			await worker.dispose();
		}
	});

	it.each([
		["coreml", "live", true],
		["coreml", undefined, false],
		["cpu", "live", false],
	] as const)("selects startup for %s with %s", async (backend, mode, live) => {
		vi.stubEnv("QCUT_FILTER_COREML_STARTUP", mode);
		const { worker } = harness({ backend });
		try {
			const args = vi.mocked(spawn).mock.calls[0][1];
			expect(Array.isArray(args) && args.includes("--async-init")).toBe(live);
		} finally {
			await worker.dispose();
		}
	});
	it.each([
		{ type: "blit", width: 128, height: 224 },
		{ type: "blit", width: 360, height: 640 },
		{ type: "texture_blit", width: 360, height: 640 },
	])("reads $type $width × $height", ({ type, width, height }) => {
		expect(
			profiles.skinBlitWidth({
				config: {
					nodes: [
						{ type, config: { size: { width, height } } },
						{ type: "skin_seg" },
					],
				},
			})
		).toBe(width);
	});
	it("rejects missing or ambiguous blits and legacy model selectors", () => {
		const scale = {
			type: "blit",
			config: { size: { width: 360, height: 640 } },
		};
		const skin = { type: "skin_seg" };
		const old = {
			...skin,
			config: {
				keyMaps: {
					pathParam: { skin_seg_model_key: "tt_skin_seg_v5.0.model" },
				},
			},
		};
		for (const config of [
			null,
			{},
			{ nodes: [skin] },
			{ nodes: [scale, scale, skin] },
			{ nodes: [scale, old] },
			{ nodes: [scale, skin, old] },
			{
				nodes: [
					skin,
					{ type: "blit", config: { size: { width: 128, height: 192 } } },
				],
			},
		]) {
			expect(() => profiles.skinBlitWidth({ config })).toThrow();
		}
	});
	it("rejects impossible network shapes", () => {
		for (const width of [0, 127, 209, 257, 2048])
			expect(() => decodeMaskHeader({ header: header({ width }) })).toThrow();
		expect(() =>
			decodeMaskHeader({ header: header({ width: 160, height: 160 }) })
		).toThrow();
	});
});
describe("independent mask pipe", () => {
	it("bounds cold model loading separately from steady frame time", async () => {
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
		const { worker, child } = harness();
		const first = worker.render(frame);
		vi.advanceTimersByTime(45_000);
		expect(child.killed).toBe(false);
		child.stdout.write(Buffer.concat([header(), Buffer.alloc(128 * 128)]));
		await first;
		const second = expect(worker.render(frame)).rejects.toThrow(
			"inference timed out"
		);
		vi.advanceTimersByTime(30_000);
		await second;
		await worker.dispose();
	});

	it("stops a stalled cold worker", async () => {
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
		const { worker, child } = harness();
		const first = expect(worker.render(frame)).rejects.toThrow(
			"startup timed out"
		);
		vi.advanceTimersByTime(120_000);
		await first;
		expect(child.killed).toBe(true);
		await worker.dispose();
	});

	it("isolates native libraries and accepts partial reads on the same worker", async () => {
		vi.stubEnv("DYLD_LIBRARY_PATH", "/wrong");
		vi.stubEnv("PYTHONPATH", "/wrong");
		const { child, worker } = harness();
		try {
			const config = vi.mocked(spawn).mock.calls[0][2];
			expect(config?.env).not.toHaveProperty("DYLD_LIBRARY_PATH");
			expect(config?.env).not.toHaveProperty("PYTHONPATH");
			const first = worker.render(frame);
			expect(child.stdin.read()).toEqual(
				Buffer.concat([header(frame), frame.rgba])
			);
			await expect(worker.render(frame)).rejects.toThrow("busy");
			const bytes = Buffer.concat([header(), Buffer.alloc(128 * 128, 15)]);
			child.stdout.write(bytes.subarray(0, 3));
			child.stdout.write(bytes.subarray(3, 15));
			child.stdout.write(bytes.subarray(15));
			const mask = await first;
			expect(mask.orientation).toBe("bottom-left");
			expect(mask.bytes[0]).toBe(15);
			const second = worker.render(frame);
			child.stdout.write(
				Buffer.concat([header({ width: 224 }), Buffer.alloc(224 * 128, 34)])
			);
			expect((await second).bytes[100]).toBe(34);
			expect(spawn).toHaveBeenCalledTimes(1);
		} finally {
			await worker.dispose();
		}
	});
	it("rejects truncated inputs before starting a response timer", async () => {
		const { worker, child } = harness();
		try {
			await expect(worker.render({ ...frame, width: 1 })).rejects.toThrow(
				"RGBA"
			);
			expect(child.stdin.readableLength).toBe(0);
		} finally {
			await worker.dispose();
		}
	});
	it.each([
		"bad-size",
		"extra",
		"crash",
		"timeout",
		"cancel",
	])("rejects a pending frame on %s without falling back", async (event) => {
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
		const { worker, child } = harness({ timeoutMs: 2000 });
		const result = expect(worker.render(frame)).rejects.toThrow();
		if (event === "bad-size") child.stdout.write(header({ width: 900 }));
		if (event === "extra")
			child.stdout.write(
				Buffer.concat([header(), Buffer.alloc(128 * 128 + 1)])
			);
		if (event === "crash") child.emit("close", 1);
		if (event === "cancel") await worker.dispose();
		if (event === "timeout") vi.advanceTimersByTime(2100);
		await result;
		expect(worker.failed).toBe(true);
		await expect(worker.render(frame)).rejects.toThrow();
		await worker.dispose();
		expect(spawn).toHaveBeenCalledTimes(1);
	});
});
