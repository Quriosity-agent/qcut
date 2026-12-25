import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startLandmarks } from "../qcut-independent-effect/effect-landmarks.js";

vi.mock("node:child_process", async (original) => {
	const api = await original<typeof import("node:child_process")>();
	const script = `
		let data=Buffer.alloc(0), count=0, badReset=false;
		process.stdin.on("data",chunk=>{
			data=Buffer.concat([data,chunk]);
			while(data.length){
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
				const result=Buffer.alloc(864);
				result.writeFloatLE(marker===4?NaN:1,0);
				result.writeFloatLE(++count,4);
				result.writeFloatLE(process.pid,8);
				process.stdout.write(result.subarray(0,31));
				process.stdout.write(result.subarray(31));
			}
		});
	`;
	return {
		...api,
		spawn: () =>
			api.spawn(process.execPath, ["-e", script], {
				stdio: ["pipe", "pipe", "ignore"],
			}),
	};
});

let root: string;
beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "effect-landmark-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

function open({
	lumi = false,
	continuousDetection = false,
	timeoutMs = 2000,
}: {
	lumi?: boolean;
	continuousDetection?: boolean;
	timeoutMs?: number;
} = {}) {
	const control = new AbortController();
	const worker = startLandmarks({
		width: 1,
		height: 1,
		signal: control.signal,
		paths: { root, python: process.execPath, script: join(root, "face.py") },
		lumi,
		continuousDetection,
		timeoutMs,
	});
	return {
		read: async ({ marker = 0 }: { marker?: number } = {}) =>
			(await worker.read({ input: Buffer.of(marker, 0, 0, 0) }))?.points[0],
		close: worker.close,
		abort: () => control.abort(),
	};
}

describe("landmark session isolation", () => {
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
