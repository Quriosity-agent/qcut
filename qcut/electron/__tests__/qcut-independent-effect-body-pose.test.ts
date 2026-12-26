import {
	mkdirSync,
	mkdtempSync,
	renameSync,
	rmSync,
	truncateSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { managedFeaturePath } from "../model-manager/paths.js";
import {
	decodePose,
	decodePairedPose,
	posePaths,
	preparePose,
	startPose,
} from "../qcut-independent-effect/effect-pose.js";
import { trackerFiles } from "../qcut-independent-effect/tracker-paths.js";

const worker = vi.hoisted(() => ({
	read: vi.fn(),
	close: vi.fn(),
	abort: vi.fn(),
}));
const pool = vi.hoisted(() => ({
	acquireLandmarks: vi.fn(() => worker),
	primeLandmarks: vi.fn(),
}));
vi.mock("../qcut-independent-effect/landmark-pool.js", () => ({
	createTrackerPool: () => pool,
}));

function sample() {
	const packet = Buffer.alloc(304);
	packet.writeFloatLE(0.25, 0);
	packet.writeFloatLE(0.5, 8);
	packet.writeFloatLE(1, 12);
	packet.writeFloatLE(0.75, 16);
	packet.writeFloatLE(0.5, 20);
	packet.writeFloatLE(0.875, 24);
	packet.writeFloatLE(1, 28);
	return packet;
}
describe("effect skeleton packets", () => {
	it("validates two fixed-length slots without treating padding as another subject", () => {
		const one = sample(),
			empty = Buffer.alloc(304);
		const two = Buffer.from(one);
		two.writeFloatLE(0.375, 16);
		const pair = decodePairedPose({ packet: Buffer.concat([one, two]) });
		expect(pair?.points[0].x).toBe(0.75);
		expect(pair?.secondary?.points[0].x).toBe(0.375);
		expect(decodePairedPose({ packet: Buffer.concat([one, empty]) })).toEqual(
			decodePose({ packet: one })
		);
		expect(decodePairedPose({ packet: Buffer.alloc(608) })).toBeNull();
		two.writeFloatLE(NaN, 16);
		for (const packet of [
			one,
			Buffer.alloc(609),
			Buffer.concat([empty, one]),
			Buffer.concat([one, two]),
		]) {
			expect(() => decodePairedPose({ packet })).toThrow(/skeleton/);
		}
	});
	it("keeps the rectangle and all 18 landmarks in bottom-left coordinates", () => {
		const pose = decodePose({ packet: sample() });
		expect(pose?.rect).toEqual({ x: 0.25, y: 0, width: 0.5, height: 1 });
		expect(pose?.points).toHaveLength(18);
		expect(pose?.points[0]).toEqual({
			x: 0.75,
			y: 0.5,
			score: 0.875,
			valid: true,
		});
		expect(pose?.points[17].valid).toBe(false);
		expect(decodePose({ packet: Buffer.alloc(304) })).toBeNull();
	});
	it.each([
		0, 303, 305,
	])("rejects a truncated or oversized packet of %i bytes", (length) => {
		expect(() => decodePose({ packet: Buffer.alloc(length) })).toThrow(
			/length/
		);
	});
	it.each([
		{ offset: 0, value: NaN },
		{ offset: 4, value: Infinity },
		{ offset: 8, value: 0 },
		{ offset: 12, value: 1.01 },
		{ offset: 16, value: 4 },
		{ offset: 24, value: -3 },
		{ offset: 300, value: 2 },
	])("rejects invalid values at $offset", ({ offset, value }) => {
		const packet = sample();
		packet.writeFloatLE(value, offset);
		expect(() => decodePose({ packet })).toThrow(/skeleton/);
	});
});

function installPose() {
	const feature = "effect-body";
	const dir = managedFeaturePath({ feature });
	mkdirSync(dir, { recursive: true });
	return trackerFiles({ feature }).map(({ name, bytes }) => {
		const file = join(dir, name);
		writeFileSync(file, "");
		truncateSync(file, bytes);
		return file;
	});
}

describe("managed skeleton workers", () => {
	let root: string;
	beforeEach(() => {
		root = mkdtempSync(join(tmpdir(), "effect-pose-"));
		vi.stubEnv("QCUT_MODEL_CACHE", root);
		vi.stubEnv("QCUT_INDEPENDENT_BEAUTY_PYTHON", process.execPath);
	});
	afterEach(() => {
		vi.unstubAllEnvs();
		vi.clearAllMocks();
		rmSync(root, { recursive: true, force: true });
	});
	const clip = {
		width: 1080,
		height: 1920,
		sharedInput: true,
		signal: new AbortController().signal,
	};
	it.each([
		[1080, 1920, 128, 227],
		[1920, 1080, 398, 224],
		[128, 190, 128, 190],
	])("sends the compact %ix%i layout to cold and reused workers", async (width, height, w, h) => {
		installPose();
		const session = startPose({
			...clip,
			width,
			height,
			sharedInput: false,
			compact: true,
		});
		const layout = Buffer.alloc(4);
		layout.writeUInt16LE(w);
		layout.writeUInt16LE(h, 2);
		expect(pool.acquireLandmarks).toHaveBeenCalledWith(
			expect.objectContaining({
				args: expect.arrayContaining([String(w), String(h)]),
				capture: expect.objectContaining({ layout }),
			})
		);
		worker.read.mockResolvedValueOnce(sample());
		await session.read({ input: Buffer.alloc(width * height * 4, 42) });
		const input = worker.read.mock.calls[0][0].input;
		expect(input).toHaveLength(w * h * 4);
		expect(input.every((value: number) => value === 42)).toBe(true);
		session.close();
	});
	it("requires a complete body pack before reserving a worker", () => {
		preparePose();
		expect(posePaths()).toBeUndefined();
		expect(() => startPose(clip)).toThrow(/Body Tracking/);
		const files = installPose();
		expect(files.length).toBe(2);
		truncateSync(files[1], 0);
		preparePose();
		expect(posePaths()).toBeUndefined();
		expect(pool.primeLandmarks).not.toHaveBeenCalled();
	});
	it("retains the priming key only until the installed files change", () => {
		const [model] = installPose();
		const key = posePaths()?.key;
		expect(key).toBeTruthy();
		preparePose();
		expect(pool.primeLandmarks).toHaveBeenCalledWith(
			expect.objectContaining({
				key,
				args: expect.arrayContaining(["--await-layout"]),
			})
		);
		const a = startPose(clip);
		expect(pool.acquireLandmarks).toHaveBeenCalledWith(
			expect.objectContaining({
				packetSize: 304,
				compact: true,
				capture: { key, layout: Buffer.from([56, 4, 128, 7]) },
			})
		);
		a.close();
		expect(worker.close).toHaveBeenCalledOnce();
		renameSync(model, model + ".prior");
		installPose();
		expect(posePaths()?.key).toBeTruthy();
		expect(posePaths()?.key).not.toBe(key);
	});
	it.each([
		true,
		false,
	])("delivers one compact buffer with shared input %s", async (sharedInput) => {
		installPose();
		const stream = startPose({ ...clip, sharedInput });
		const input = new Uint8Array((sharedInput ? 360 * 640 : 1080 * 1920) * 4);
		worker.read.mockResolvedValueOnce(sample());
		const pose = await stream.read({ input });
		expect(pose?.points[0].valid).toBe(true);
		const sent = worker.read.mock.calls[0][0].input;
		expect(sent.byteLength).toBe(360 * 640 * 4);
		expect(sent === input).toBe(sharedInput);
	});
	it("discards a desynchronized stream", async () => {
		installPose();
		const stream = startPose(clip);
		worker.read.mockResolvedValueOnce(Buffer.alloc(4));
		await expect(
			stream.read({ input: new Uint8Array(360 * 640 * 4) })
		).rejects.toThrow(/length/);
		expect(worker.abort).toHaveBeenCalledOnce();
	});
	it("rejects short input before writing to the pipe", async () => {
		installPose();
		await expect(
			startPose(clip).read({ input: Buffer.alloc(4) })
		).rejects.toThrow(/length/);
		expect(worker.read).not.toHaveBeenCalled();
		expect(worker.abort).toHaveBeenCalledOnce();
	});
	it("validates geometry and cancellation before acquiring a worker", () => {
		const controller = new AbortController();
		controller.abort();
		expect(() => startPose({ ...clip, signal: controller.signal })).toThrow();
		for (const width of [0, NaN, 0.5, 1081, 65536])
			expect(() => startPose({ ...clip, width })).toThrow(/dimensions/);
		expect(pool.acquireLandmarks).not.toHaveBeenCalled();
	});
});
