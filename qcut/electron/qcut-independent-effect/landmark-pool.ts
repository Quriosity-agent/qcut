import { spawn } from "node:child_process";
import type { Socket } from "node:net";
import { independentBeautyEnvironment } from "../beauty-lab/beauty-lab-runtime-environment.js";

interface Launch {
	python: string;
	args: string[];
}

const IDLE_MS = 10_000;
const RESET = Buffer.from("R");

function launch({ python, args }: Launch) {
	const child = spawn(python, args, {
		stdio: ["pipe", "pipe", "ignore"],
		env: independentBeautyEnvironment({ environment: process.env }),
	});
	const closed = new Promise<void>((resolve) =>
		child.once("close", () => resolve())
	);
	let failure: Error | undefined;
	let request:
		| {
				resolve: (payload: Buffer) => void;
				reject: (error: Error) => void;
				timer: ReturnType<typeof setTimeout>;
				response: Buffer;
				offset: number;
		  }
		| undefined;
	function stop(error: Error) {
		if (failure) return;
		failure = error;
		if (request) {
			clearTimeout(request.timer);
			request.reject(error);
			request = undefined;
		}
		child.kill("SIGKILL");
	}
	child.once("error", stop);
	child.stdin.on("error", stop);
	child.stdout.on("error", stop);
	child.once("close", () => stop(new Error("Effect landmark worker exited.")));
	child.stdout.on("data", (chunk: Buffer) => {
		if (!request || request.offset + chunk.length > request.response.length)
			return stop(new Error("Excess effect landmark bytes."));
		request.offset += chunk.copy(request.response, request.offset);
		if (request.offset !== request.response.length) return;
		clearTimeout(request.timer);
		request.resolve(request.response);
		request = undefined;
	});
	return {
		closed,
		stop,
		available: () => !failure && !request && child.exitCode === null,
		configure({ layout }: { layout: Buffer }) {
			child.stdin.write(layout);
		},
		reference({ idle }: { idle: boolean }) {
			// Pipe handles also keep a CLI process alive after the renderer closes.
			const method = idle ? "unref" : "ref";
			child[method]();
			for (const pipe of [child.stdin, child.stdout])
				(pipe as Partial<Socket>)[method]?.();
		},
		async exchange({
			command,
			data,
			length,
			timeoutMs,
		}: {
			command: Buffer;
			data?: Uint8Array;
			length: number;
			timeoutMs: number;
		}) {
			if (failure) throw failure;
			if (request) throw new Error("Effect landmark worker is busy.");
			return new Promise<Buffer>((resolve, reject) => {
				const timer = setTimeout(
					() => stop(new Error("Effect landmark timeout.")),
					timeoutMs
				);
				request = {
					resolve,
					reject,
					timer,
					response: Buffer.alloc(length),
					offset: 0,
				};
				child.stdin.write(command);
				if (data) child.stdin.write(data);
			});
		},
	};
}

type Connection = ReturnType<typeof launch>;

export function createTrackerPool() {
	let spare:
		| {
				key: string;
				runtimeKey: string;
				deferred: boolean;
				worker: Connection;
				timer: ReturnType<typeof setTimeout>;
		  }
		| undefined;

	function discard() {
		if (!spare) return;
		clearTimeout(spare.timer);
		spare.worker.stop(new Error("Idle effect landmark worker expired."));
		spare = undefined;
	}

	function reserve({
		worker,
		key,
		runtimeKey,
		deferred,
	}: {
		worker: Connection;
		key: string;
		runtimeKey: string;
		deferred: boolean;
	}) {
		discard();
		worker.reference({ idle: true });
		spare = {
			key,
			runtimeKey,
			worker,
			deferred,
			timer: setTimeout(discard, IDLE_MS).unref(),
		};
	}

	function primeLandmarks({ python, args, key }: Launch & { key: string }) {
		if (spare?.worker.available() && spare.runtimeKey === key) return;
		reserve({
			worker: launch({ python, args }),
			key,
			runtimeKey: key,
			deferred: true,
		});
	}

	interface Capture {
		key: string;
		layout: Buffer;
	}

	function take({
		key,
		python,
		args,
		capture,
	}: Launch & { key: string; capture?: Capture }) {
		if (spare?.worker.available()) {
			const { worker, timer, deferred } = spare;
			if (spare.key === (deferred ? capture?.key : key)) {
				clearTimeout(timer);
				spare = undefined;
				worker.reference({ idle: false });
				if (deferred && capture) worker.configure({ layout: capture.layout });
				return worker;
			}
		}
		discard();
		return launch({ python, args });
	}

	async function park({
		worker,
		key,
		runtimeKey,
	}: {
		worker: Connection;
		key: string;
		runtimeKey: string;
	}) {
		try {
			const reply = await worker.exchange({
				command: RESET,
				length: 1,
				timeoutMs: 2000,
			});
			if (!reply.equals(RESET) || !worker.available())
				throw new Error("Effect landmark reset failed.");
		} catch {
			worker.stop(new Error("Cannot reuse effect landmark worker."));
			return worker.closed;
		}
		reserve({ worker, key, runtimeKey, deferred: false });
	}

	function acquireLandmarks({
		python,
		args,
		key,
		signal,
		packetSize,
		timeoutMs,
		capture,
		compact,
	}: Launch & {
		key: string;
		signal: AbortSignal;
		packetSize: number;
		timeoutMs?: number;
		capture?: Capture;
		compact: boolean;
	}) {
		signal.throwIfAborted();
		const worker = take({ python, args, key, capture });
		const command = Buffer.from(compact ? "S" : "F");
		let closing: Promise<void> | undefined;
		let ready = false;
		function abort() {
			if (closing) return;
			signal.removeEventListener("abort", abort);
			worker.stop(new Error("Effect landmark worker cancelled."));
			closing = worker.closed;
		}
		signal.addEventListener("abort", abort, { once: true });
		return {
			abort,
			async read({ input }: { input: Uint8Array }) {
				if (closing) throw new Error("Effect landmarks closed.");
				const response = await worker.exchange({
					command,
					data: input,
					length: packetSize,
					timeoutMs: timeoutMs ?? (ready ? 30000 : 120000),
				});
				ready = true;
				return response;
			},
			close() {
				if (!closing) {
					if (!ready || !worker.available()) abort();
					else {
						signal.removeEventListener("abort", abort);
						closing = park({ worker, key, runtimeKey: capture?.key ?? key });
					}
				}
				return closing ?? worker.closed;
			},
		};
	}

	return { primeLandmarks, acquireLandmarks };
}
export const { primeLandmarks, acquireLandmarks } = createTrackerPool();
