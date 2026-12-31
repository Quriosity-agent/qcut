import { spawn } from "node:child_process";
import type { Socket } from "node:net";
import { basename } from "node:path";
import { independentBeautyEnvironment } from "../beauty-lab/beauty-lab-runtime-environment.js";

interface Launch {
	python: string;
	args: string[];
}

const RESET = Buffer.from("R");
const LAYOUT_READY = "L".charCodeAt(0);
const IDLE_MS = 10_000;
const BOOTSTRAP_MS = 480_000;
const FIRST_FRAME_MS = 120_000;
const FRAME_MS = 30_000;

function landmarkProtocol({ args }: Pick<Launch, "args">) {
	if (args[0] !== "-B" || args[1] !== "-s") return;
	const script = basename(args[2] ?? "");
	// Head capture uses a positional root and always serves managed frames.
	if (script === "effect_head_worker.py") {
		if (args[6] === "--effect-models" && args[8] === "--head-models")
			return { generators: 0 };
		return;
	}
	if (!args.includes("--managed-frames")) return;
	if (
		script === "effect_expression.py" ||
		script === "effect_fitting.py" ||
		script === "effect_dense_fitting.py" ||
		script === "effect_fitting_camera.py" ||
		script === "effect_orbit_worker.py"
	)
		return { generators: 0 };
	if (script === "effect_face_worker.py")
		return { generators: 0, deferred: args.includes("--await-layout") };
	if (script === "effect_expression_head.py")
		return { generators: Number(args.includes("--baoman-models")) };
	if (script === "effect_portrait_flow.py") {
		const mode = args.indexOf("--portrait-mode");
		return { generators: mode >= 0 && args[mode + 1] === "cartoon" ? 2 : 1 };
	}
}

function launch({ python, args }: Launch) {
	const protocol = landmarkProtocol({ args });
	let booting = !!protocol;
	const child = spawn(python, args, {
		stdio: ["pipe", "pipe", "ignore"],
		env: {
			...independentBeautyEnvironment({ environment: process.env }),
			QCUT_EFFECT_LANDMARK_PROTOCOL: protocol ? "1" : "0",
		},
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
				framed: boolean;
				compiling: boolean;
				fixedDeadline: boolean;
		  }
		| undefined;
	let layoutTimer = protocol?.deferred
		? deadline({ phase: "layout warmup", ms: BOOTSTRAP_MS }).unref()
		: undefined;
	let onWarmup: (() => void) | undefined;
	function finishWarmup() {
		if (!layoutTimer) return;
		clearTimeout(layoutTimer);
		layoutTimer = undefined;
		onWarmup?.();
		onWarmup = undefined;
	}
	function stop(error: Error) {
		if (failure) return;
		failure = error;
		finishWarmup();
		if (request) {
			clearTimeout(request.timer);
			request.reject(error);
			request = undefined;
		}
		child.kill("SIGKILL");
	}
	function deadline({ phase, ms }: { phase: string; ms: number }) {
		return setTimeout(
			() => stop(new Error(`Effect landmark ${phase} timeout.`)),
			ms
		);
	}

	// Only read progress tags before D. The fixed-size binary payload may start
	// with any byte, including a progress tag. R still has a one-byte reply.
	function progress({ tag }: { tag: string }) {
		if (!request || !protocol) return false;
		if (booting && tag === "B") {
			booting = false;
		} else if (!booting && tag === "D") {
			request.framed = false;
			return true;
		} else if (
			!booting &&
			tag === "C" &&
			!request.compiling &&
			protocol.generators > 0
		) {
			// A second cartoon generator can first become visible mid-clip.
			protocol.generators--;
			request.compiling = true;
		} else {
			return false;
		}
		if (!request.fixedDeadline) {
			clearTimeout(request.timer);
			request.timer = deadline({
				phase: request.compiling ? "style initialization" : "first frame",
				ms: FIRST_FRAME_MS,
			});
		}
		return true;
	}
	child.once("error", stop);
	child.stdin.on("error", stop);
	child.stdout.on("error", stop);
	child.once("close", () => stop(new Error("Effect landmark worker exited.")));
	child.stdout.on("data", (chunk: Buffer) => {
		let offset = 0;
		// An early claimant can receive L and the first B/D reply in one read.
		if (layoutTimer) {
			if (chunk[0] !== LAYOUT_READY)
				return stop(new Error("Invalid effect landmark layout progress."));
			finishWarmup();
			offset++;
			if (offset === chunk.length) return;
		}
		if (!request) return stop(new Error("Excess effect landmark bytes."));
		while (request.framed && offset < chunk.length) {
			if (!progress({ tag: String.fromCharCode(chunk[offset]) }))
				return stop(new Error("Invalid effect landmark progress."));
			offset++;
		}
		if (offset === chunk.length) return;
		if (request.offset + chunk.length - offset > request.response.length)
			return stop(new Error("Excess effect landmark bytes."));
		request.offset += chunk.copy(request.response, request.offset, offset);
		if (request.offset !== request.response.length) return;
		clearTimeout(request.timer);
		request.resolve(request.response);
		request = undefined;
	});
	return {
		closed,
		stop,
		available: () => !failure && !request && child.exitCode === null,
		whenWarm({ settled }: { settled: () => void }) {
			if (layoutTimer) onWarmup = settled;
			else settled();
		},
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
			first = false,
			timeoutMs,
		}: {
			command: Buffer;
			data?: Uint8Array;
			length: number;
			first?: boolean;
			timeoutMs?: number;
		}) {
			if (failure) throw failure;
			if (request) throw new Error("Effect landmark worker is busy.");
			return new Promise<Buffer>((resolve, reject) => {
				const framed = !!protocol && command !== RESET;
				const phase = booting
					? "bootstrap"
					: first
						? "first frame"
						: "inference";
				const timer = deadline({
					phase,
					ms:
						timeoutMs ??
						(booting ? BOOTSTRAP_MS : first ? FIRST_FRAME_MS : FRAME_MS),
				});
				request = {
					resolve,
					reject,
					timer,
					framed,
					compiling: false,
					fixedDeadline: timeoutMs !== undefined,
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

interface Reservation {
	key: string;
	runtimeKey: string;
	deferred: boolean;
	worker: Connection;
	timer?: ReturnType<typeof setTimeout>;
}

export function createTrackerPool() {
	let spare: Reservation | undefined;

	function discard() {
		if (!spare) return;
		clearTimeout(spare.timer);
		spare.worker.stop(new Error("Idle effect landmark worker expired."));
		spare = undefined;
	}

	function reserve({ worker, key, runtimeKey, deferred }: Reservation) {
		discard();
		worker.reference({ idle: true });
		const entry: Reservation = { key, runtimeKey, worker, deferred };
		spare = entry;
		worker.whenWarm({
			settled() {
				if (spare !== entry) return;
				if (!worker.available()) {
					spare = undefined;
					return;
				}
				spare.timer = setTimeout(discard, IDLE_MS).unref();
			},
		});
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
					first: !ready,
					timeoutMs,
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
