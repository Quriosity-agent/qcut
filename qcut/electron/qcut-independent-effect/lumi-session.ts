import { sharePassSources } from "./pass-sources.js";
import { loadMagnifier } from "./magnifier.js";
import type { MagnifierPreset } from "./magnifier-presets.js";
import { spawn } from "node:child_process";
import { lumiBinary } from "./lumi-host.js";
import { loadLumiMaterial, lumiClock } from "./lumi-material.js";
import type { LumiPreset } from "./lumi-presets.js";
import type { EffectSession } from "./session.js";

interface PendingFrame {
	bytes: Buffer;
	offset: number;
	resolve: (bytes: Uint8Array) => void;
	reject: (error: Error) => void;
	timer: ReturnType<typeof setTimeout>;
}

export async function openLumiSession({
	profile,
	width,
	height,
	speed,
	values = [],
	signal,
}: {
	profile: LumiPreset | MagnifierPreset;
	values?: readonly (number | undefined)[];
	width: number;
	height: number;
	speed: number;
	signal: AbortSignal;
}): Promise<EffectSession> {
	signal.throwIfAborted();
	const [{ material, pixels }, file] = await Promise.all([
		profile.family === "magnifier"
			? loadMagnifier({ profile, width, height, values, signal })
			: loadLumiMaterial({ effectId: profile.effectId, signal }).then(
					(material) => ({ material, pixels: [] })
				),
		lumiBinary(),
	]);
	return openMaterialSession({
		width,
		height,
		material,
		pixels,
		signal,
		file,
		clock: ({ seconds }) =>
			profile.family === "magnifier"
				? { progress: 0, intensity: 0 }
				: lumiClock({ clock: profile.clock, speed, seconds }),
	});
}
export async function openMaterialSession<T extends { source: string }>({
	width,
	height,
	signal,
	material,
	pixels = [],
	clock,
	file,
}: {
	width: number;
	height: number;
	signal: AbortSignal;
	material: T;
	pixels?: readonly Uint8Array[];
	file?: string;
	clock: ({ seconds, duration }: { seconds: number; duration: number }) => {
		progress: number;
		intensity: number;
	};
}): Promise<EffectSession> {
	signal.throwIfAborted();
	return openFrameWorker({
		file: file ?? (await lumiBinary()),
		width,
		height,
		material,
		pixels,
		signal,
		prepare: (frame) => {
			const { progress, intensity } = clock(frame);
			const timing = Buffer.alloc(8);
			timing.writeFloatLE(progress, 0);
			timing.writeFloatLE(intensity, 4);
			return timing;
		},
	});
}
export function openFrameWorker({
	file,
	width,
	height,
	material,
	pixels,
	signal,
	prepare,
	bypass,
}: {
	file: string;
	width: number;
	height: number;
	material: object;
	pixels: readonly Uint8Array[];
	signal: AbortSignal;
	bypass?: (frame: { seconds: number; duration: number }) => boolean;
	prepare: (frame: {
		input: Uint8Array;
		slots?: readonly Uint8Array[];
		spectrum?: Float32Array;
		seconds: number;
		duration: number;
	}) => Buffer | Promise<readonly Uint8Array[]>;
}): EffectSession {
	signal.throwIfAborted();
	const header = Buffer.from(
		JSON.stringify({ width, height, ...sharePassSources({ material }) })
	);
	if (header.length > 131072) throw new Error("Oversized effect material.");
	const prefix = Buffer.alloc(4);
	prefix.writeUInt32LE(header.length);
	const size = width * height * 4;
	const worker = spawn(file, [], { stdio: ["pipe", "pipe", "pipe"] });
	let failure: Error | undefined;
	let pending: PendingFrame | undefined;
	let preparing = false;
	let detail = "";
	function stop(error: Error) {
		if (failure) return;
		failure = error;
		if (pending) {
			clearTimeout(pending.timer);
			pending.reject(error);
			pending = undefined;
		}
		if (worker.exitCode === null && !worker.killed) worker.kill("SIGKILL");
	}
	const abort = () => stop(new Error("Effect session aborted."));
	const closed = new Promise<void>((resolve) => {
		worker.once("close", (code) => {
			signal.removeEventListener("abort", abort);
			stop(new Error(`QCut GL worker exited (${code}): ${detail}`));
			resolve();
		});
	});
	worker.on("error", stop);
	worker.stdin.on("error", stop);
	worker.stdout.on("error", stop);
	worker.stderr.on("error", stop);
	worker.stderr.on("data", (chunk: Buffer) => {
		detail = (detail + chunk.toString()).slice(-800);
	});
	worker.stdout.on("data", (chunk: Buffer) => {
		if (!pending || pending.offset + chunk.length > size) {
			stop(new Error("Unexpected GL frame length."));
			return;
		}
		pending.offset += chunk.copy(pending.bytes, pending.offset);
		if (pending.offset === size) {
			clearTimeout(pending.timer);
			pending.resolve(pending.bytes);
			pending = undefined;
		}
	});
	signal.addEventListener("abort", abort, { once: true });
	worker.stdin.write(prefix);
	worker.stdin.write(header);
	for (const rgba of pixels) worker.stdin.write(rgba);
	return {
		async draw({ input, seconds, duration, spectrum, slots }) {
			signal.throwIfAborted();
			if (failure) throw failure;
			if (pending || preparing) throw new Error("Concurrent GL frame request.");
			if (input.byteLength !== size)
				throw new Error("Invalid GL frame length.");
			if (bypass?.({ seconds, duration })) return Buffer.from(input);
			let chunks: readonly Uint8Array[];
			preparing = true;
			try {
				const data = prepare({ input, seconds, duration, spectrum, slots });
				chunks = Buffer.isBuffer(data) ? [data] : await data;
			} finally {
				preparing = false;
			}
			if (failure) throw failure;
			signal.throwIfAborted();
			return new Promise<Uint8Array>((resolve, reject) => {
				pending = {
					bytes: Buffer.allocUnsafe(size),
					offset: 0,
					resolve,
					reject,
					timer: setTimeout(
						() => stop(new Error("Timed out rendering GL frame.")),
						30000
					),
				};
				for (const chunk of chunks) worker.stdin.write(chunk);
				worker.stdin.write(input);
			});
		},
		close() {
			stop(new Error("Effect session closed."));
			return closed;
		},
	};
}
