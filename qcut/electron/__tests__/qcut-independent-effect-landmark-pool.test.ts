import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	startLandmarks,
	prepareLandmarks,
} from "../qcut-independent-effect/effect-landmarks.js";

vi.mock("node:child_process", async (original) => {
	const api = await original<typeof import("node:child_process")>();
	const script = `
        let expectLayout = process.argv[1] === 'defer', layout = -1;
		let data=Buffer.alloc(0), count=0, badReset=false;
		process.stdin.on("data",chunk=>{
			data=Buffer.concat([data,chunk]);
			while(data.length){
                if(expectLayout){
                    if(data.length<5)return;
                    if(data.readUInt16LE()!==1||data.readUInt16LE(2)!==1)process.exit(7);
                    layout=data[4];
                    data=data.subarray(5);
                    expectLayout=false;
                    continue;
                }
				if(data[0]===82){
					count=0;
					process.stdout.write(badReset?"X":"R");
					data=data.subarray(1);
					continue;
				}
				if(data.length<5) return;
				if(data[0]!==70) process.exit(2);
				const marker=data[1];
				data=data.subarray(5);
				if(marker===1) continue;
				if(marker===2) process.exit(1);
				if(marker===3) badReset=true;
				const camera=process.argv[2]==="camera" && (layout===-1||!(layout&16));
				const result=Buffer.alloc(camera?912:864);
				result.writeFloatLE(marker===4?NaN:1,0);
				result.writeFloatLE(++count,4);
				result.writeFloatLE(process.pid,8);
                result.writeFloatLE(layout,12);
				process.stdout.write(result.subarray(0,31));
				process.stdout.write(result.subarray(31));
			}
		});
	`;
	return {
		...api,
		spawn: (_command: string, args: string[]) =>
			api.spawn(
				process.execPath,
				[
					"-e",
					script,
					args.includes("--await-layout") ? "defer" : "direct",
					args.includes("--face-camera") ? "camera" : "2d",
				],
				{
					stdio: ["pipe", "pipe", "ignore"],
				}
			),
	};
});

let root: string;
beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "effect-landmark-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

function paths() {
	return { root, python: process.execPath, script: join(root, "face.py") };
}

function open({
	sceneCamera,
	lumi = false,
	continuousDetection = false,
	landmarksOnly = false,
	timeoutMs = 2000,
}: {
	sceneCamera?: "sprite" | "vertical" | "portrait";
	lumi?: boolean;
	continuousDetection?: boolean;
	landmarksOnly?: boolean;
	timeoutMs?: number;
} = {}) {
	const control = new AbortController();
	const worker = startLandmarks({
		width: 1,
		height: 1,
		signal: control.signal,
		paths: paths(),
		sceneCamera,
		initialFrame: sceneCamera ? "timeline" : "native",
		lumi,
		continuousDetection,
		landmarksOnly,
		timeoutMs,
	});
	return {
		read: async ({ marker = 0 }: { marker?: number } = {}) =>
			(await worker.read({ input: Buffer.of(marker, 0, 0, 0) }))?.points[0],
		layout: async () =>
			(await worker.read({ input: Buffer.alloc(4) }))?.points[1].x,
		close: worker.close,
		abort: () => control.abort(),
	};
}

describe("landmark session isolation", () => {
	it.each([
		["sprite", 67],
		["vertical", 131],
		["portrait", 195],
	] as const)("defers the %s scene projection with its own tracking layout", async (sceneCamera, layout) => {
		expect(() => open({ sceneCamera, lumi: true })).toThrow("calibrated");
		writeFileSync(join(root, "effect-face-camera-v1.npz"), "geometry");
		expect(() =>
			open({ sceneCamera, lumi: true, landmarksOnly: true })
		).toThrow("calibrated");
		expect(() => open({ sceneCamera })).toThrow("calibrated");
		prepareLandmarks({ paths: paths() });
		const first = open({ lumi: true, sceneCamera });
		expect(await first.layout()).toBe(layout);
		const pose = await first.read();
		await first.close();
		const different = open({
			lumi: true,
			sceneCamera: sceneCamera === "vertical" ? "sprite" : "vertical",
		});
		expect((await different.read())?.y).not.toBe(pose?.y);
		await different.close();
	});

	it("reserves the camera-capable process for 2D work without appending a transform", async () => {
		writeFileSync(join(root, "effect-face-camera-v1.npz"), "geometry");
		prepareLandmarks({ paths: paths() });
		const first = open({ lumi: true, landmarksOnly: true });
		expect(await first.layout()).toBe(18);
		const pose = await first.read();
		await first.close();
		const again = open({ lumi: true, landmarksOnly: true });
		expect((await again.read())?.y).toBe(pose?.y);
		await again.close();
		const camera = open({ lumi: true });
		expect((await camera.read())?.y).not.toBe(pose?.y);
		await camera.close();
		const direct = open({ lumi: true, landmarksOnly: true });
		expect(await direct.layout()).toBe(-1);
		direct.abort();
		await direct.close();
	});
	it("keeps a reset tracker for the same runtime and prepares a new layout after an update", async () => {
		const old = open();
		const pose = await old.read();
		await old.close();
		prepareLandmarks({ paths: paths() });
		const next = open();
		expect((await next.read())?.y).toBe(pose?.y);
		await next.close();
		writeFileSync(join(root, "face.py"), "updated");
		prepareLandmarks({ paths: paths() });
		const changed = open({ lumi: true });
		expect(await changed.layout()).toBe(2);
		expect((await changed.read())?.y).not.toBe(pose?.y);
		changed.abort();
		await changed.close();
	});
	it("configures a reserved process once and keeps the selected capture mode after reset", async () => {
		prepareLandmarks({ paths: paths() });
		prepareLandmarks({ paths: paths() });
		const first = open({ continuousDetection: true });
		expect(await first.layout()).toBe(4);
		const pose = await first.read();
		await first.close();
		const next = open({ continuousDetection: true });
		expect((await next.read())?.y).toBe(pose?.y);
		expect(await next.layout()).toBe(4);
		next.abort();
		await next.close();
	});
	it("drops an unconfigured process when its script changes and cancels before input", async () => {
		prepareLandmarks({ paths: paths() });
		writeFileSync(join(root, "face.py"), "v3");
		const direct = open();
		expect(await direct.layout()).toBe(-1);
		direct.abort();
		await direct.close();
		prepareLandmarks({ paths: paths() });
		const cancelled = open({ lumi: true });
		cancelled.abort();
		await cancelled.close();
		const fresh = open({ lumi: true });
		expect(await fresh.layout()).toBe(-1);
		fresh.abort();
		await fresh.close();
	});
	it("reuses a reset process without sharing history, cancellation or a stale reader", async () => {
		const first = open();
		const origin = await first.read();
		expect(origin?.x).toBe(1);
		expect((await first.read())?.x).toBe(2);
		await first.close();
		const next = open();
		first.abort();
		await expect(first.read()).rejects.toThrow(/closed/);
		expect(await next.read()).toEqual(origin);
		next.abort();
		await next.close();
	});
	it("invalidates a warm process on a changed script, tracking mode or failed reset", async () => {
		const first = open();
		const one = await first.read();
		await first.close();
		writeFileSync(join(root, "face.py"), "v2");
		const changed = open();
		const two = await changed.read();
		expect(two?.y).not.toBe(one?.y);
		await changed.close();
		const lumi = open({ lumi: true });
		const three = await lumi.read({ marker: 3 });
		expect(three?.y).not.toBe(two?.y);
		await lumi.close();
		const fresh = open({ lumi: true });
		expect((await fresh.read())?.y).not.toBe(three?.y);
		fresh.abort();
		await fresh.close();
	});
	it("isolates continuous detection from periodic detection at the same resolution", async () => {
		const periodic = open();
		const first = await periodic.read();
		await periodic.close();
		const continuous = open({ continuousDetection: true });
		const acquired = await continuous.read();
		expect(acquired?.y).not.toBe(first?.y);
		await continuous.close();
		const next = open({ continuousDetection: true });
		expect(await next.read()).toEqual(acquired);
		next.abort();
		await next.close();
	});
	it("keeps simultaneous requests separate and discards a cancelled worker", async () => {
		const one = open(),
			two = open();
		const [a, b] = await Promise.all([one.read(), two.read()]);
		expect(a?.y).not.toBe(b?.y);
		const pending = one.read({ marker: 1 });
		await expect(one.read()).rejects.toThrow(/busy/);
		one.abort();
		await expect(pending).rejects.toThrow(/cancelled/);
		expect((await two.read())?.x).toBe(2);
		two.abort();
		await Promise.all([one.close(), two.close()]);
	});
	it.each([
		[1, /timeout/],
		[2, /exited/],
		[4, /Invalid/],
	] as const)("discards a broken worker %i", async (marker, expected) => {
		const worker = open({ timeoutMs: marker === 1 ? 60 : 2000 });
		await expect(worker.read({ marker })).rejects.toThrow(expected);
		await worker.close();
		const fresh = open();
		expect((await fresh.read())?.x).toBe(1);
		fresh.abort();
		await fresh.close();
	});
});
