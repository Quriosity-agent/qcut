import {
	decodePortraitRegion,
	PORTRAIT_REGION_BYTES,
	portraitMaskLimit,
} from "./portrait-mask-layout.js";
import { portraitWorkerControl } from "./portrait-worker-control.js";
import { portraitModel } from "./portrait-model.js";
import { managedFeaturePath } from "../model-manager/paths.js";
import { spawn } from "node:child_process";
import type { Socket } from "node:net";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { independentBeautyEnvironment } from "../beauty-lab/beauty-lab-runtime-environment.js";
import {
	usesSwingGrain,
	type IndependentGraphProfile,
} from "./graph-profiles.js";
import type { IndependentFilterRequest } from "./contract.js";
import {
	createSequencedSkinMaskSource,
	type SkinMaskFrame,
	type SkinMaskSource,
} from "./skin-mask-source.js";
import {
	configuredV50Root,
	resolveSkinBlit,
	skinProfileProvider,
} from "./skin-profile.js";
import {
	filterExecutionPaths,
	filterSkinProvider,
	type FilterSkinProvider,
} from "./skin-provider.js";
import { FilterResponseBuffer } from "./response-buffer.js";

const HEADER_BYTES = 8;
const UNSUPPORTED_V50_FRAME = Buffer.alloc(HEADER_BYTES);
const FLOAT_LOAD = Buffer.from("QSKINFLT");
const STARTUP_TIMEOUT_MS = 120_000;
const FRAME_TIMEOUT_MS = 30_000;

const workerBackends = {
	"qcut-coreml-skin-v1": "coreml",
	"qcut-onnx-skin-v1": "cpu",
	"qcut-v50-skin-v1": "v50",
} as const;

function workerPaths({ v50, scene }: { v50: boolean; scene: boolean }) {
	const resources = (process as NodeJS.Process & { resourcesPath?: string })
		.resourcesPath;
	const relative = scene
		? "research/filter_scene_worker.py"
		: "research/filter_skin_worker.py";
	const script = [
		...(resources ? [join(resources, "independent-beauty", relative)] : []),
		resolve(__dirname, "../../research/independent-beauty", relative),
		resolve(__dirname, "../../../research/independent-beauty", relative),
	].find((path) => existsSync(path));
	if (!script) throw new Error("QCut independent filter worker is missing.");
	const { runtimeRoot: runtime, python } = filterExecutionPaths({
		environment: process.env,
	});
	if (
		!existsSync(python) ||
		(!scene && !v50 && !existsSync(join(runtime, "research")))
	)
		throw new Error(
			"Independent filter runtime missing. Set QCUT_INDEPENDENT_BEAUTY_RUNTIME and QCUT_INDEPENDENT_BEAUTY_PYTHON."
		);
	return { runtime, python, script };
}

export function portraitWorkerFiles({
	backend,
	short,
}: {
	backend: string;
	short: number;
}) {
	const { python, script } = workerPaths({ scene: true, v50: false });
	const model = portraitModel({ backend });
	const root = managedFeaturePath({ feature: model.feature });
	const files = [python, script, join(root, model.name)];
	if (
		model.feature === "filter-scenes" &&
		(short === 128 || backend.startsWith("portrait-effect"))
	)
		files.push(join(root, "portrait-v15-fc.f32"));
	return files;
}

export function decodeMaskHeader({
	header,
	sky = false,
	video = false,
	portraitEffect = false,
}: {
	header: Buffer;
	sky?: boolean;
	video?: boolean;
	portraitEffect?: boolean;
}) {
	const width = header.readUInt32LE(0);
	const height = header.readUInt32LE(4);
	if (sky) {
		if (width !== 320 || height !== 320)
			throw new Error("Invalid sky mask dimensions.");
		return { width, height };
	}
	const long = Math.max(width, height);
	const limit = portraitMaskLimit({ portraitEffect });
	if (
		Math.min(width, height) !== (video ? 288 : 128) ||
		long > (video ? 1536 : limit) ||
		long % 16 !== 0
	)
		throw new Error("Invalid independent skin mask dimensions.");
	return { width, height };
}

export function startSkinWorker({
	short,
	paths: overridePaths,
	effectProtocol = false,
	timeoutMs,
	backend = "cpu",
	swing = false,
	warmSwing = false,
	maskProvider,
}: {
	short: 128 | 192 | 320 | 360;
	paths?: ReturnType<typeof workerPaths>;
	effectProtocol?: boolean;
	timeoutMs?: number;
	backend?:
		| "cpu"
		| "coreml"
		| "v50"
		| "portrait"
		| "portrait-v16"
		| "portrait-relight"
		| "portrait-video"
		| "portrait-binary"
		| "portrait-region"
		| "portrait-effect-region"
		| "portrait-effect"
		| "sky";
	swing?: boolean;
	warmSwing?: boolean;
	maskProvider?: FilterSkinProvider;
}) {
	const v50Root = backend === "v50" ? configuredV50Root() : undefined;
	if (
		backend === "v50" &&
		(short !== 360 ||
			!v50Root ||
			(maskProvider ?? filterSkinProvider({ skinModel: "v50" })) ===
				"jianying-local-skin-v1")
	)
		throw new Error(
			"Skin v5.0 requires an independent backend, a 360 blit and a complete QCUT_FILTER_V50_ROOT."
		);
	const region =
		backend === "portrait-region" ||
		backend === "portrait-v16" ||
		backend === "portrait-effect-region";
	const fullMatte =
		backend === "portrait-effect" || backend === "portrait-effect-region";
	const silhouette =
		backend === "portrait-region" ||
		backend === "portrait-v16" ||
		backend === "portrait-relight" ||
		backend === "portrait-binary";
	if (silhouette && short !== 128)
		throw new RangeError("Expected a 128 silhouette blit.");
	const video = backend === "portrait-video";
	const portraitEffect =
		fullMatte || silhouette || (backend === "portrait" && short === 128);
	if ((video || fullMatte) && short !== 360)
		throw new RangeError("Expected a 360 portrait effect blit.");
	const scene =
		video ||
		silhouette ||
		backend === "portrait" ||
		fullMatte ||
		backend === "sky";
	const camera =
		effectProtocol &&
		(backend === "cpu" || backend === "coreml") &&
		short === 360 &&
		!warmSwing;
	if (effectProtocol && !camera && (!scene || backend === "sky"))
		throw new Error(
			"Effect protocol requires a portrait or 360 camera skin model."
		);
	const paths = overridePaths ?? workerPaths({ v50: backend === "v50", scene });
	const modelRoot = scene
		? managedFeaturePath({ feature: portraitModel({ backend }).feature })
		: (v50Root ?? paths.runtime);
	const args = ["-B", "-s", paths.script, String(short), modelRoot, backend];
	if (warmSwing) args.push("--swing-warm");
	else if (swing) args.push("--swing");
	// Offline renders keep a repeatable handoff. Live probes can race initialization against inference.
	const live =
		!warmSwing &&
		backend === "coreml" &&
		process.env.QCUT_FILTER_COREML_STARTUP === "live";
	if (live) args.push("--async-init");
	const deferredSkin = camera && !live;
	const child = spawn(paths.python, args, {
		stdio: ["pipe", "pipe", "pipe"],
		env: {
			...independentBeautyEnvironment({ environment: process.env }),
			QCUT_EFFECT_MASK_PROTOCOL: effectProtocol ? "1" : "0",
			QCUT_FILTER_V51_SHAPES:
				backend === "v50" || process.env.QCUT_INDEPENDENT_BEAUTY_RUNTIME
					? ""
					: managedFeaturePath({ feature: "filter-v51" }),
		},
	});
	const maskEdge = portraitMaskLimit({ portraitEffect });
	const regionBytes = region ? PORTRAIT_REGION_BYTES : 0;
	const buffer = new FilterResponseBuffer({
		maximumBytes:
			(deferredSkin ? FLOAT_LOAD.length : 0) +
			HEADER_BYTES +
			regionBytes +
			(video ? 288 * 1536 : backend === "sky" ? 320 * 320 : 128 * maskEdge),
	});
	let waitingForReady = false;
	let ready = false;
	let stderr = "";
	let failed: Error | undefined;
	let pending:
		| {
				resolve: (frame: SkinMaskFrame) => void;
				reject: (error: Error) => void;
				dimensions?: { width: number; height: number };
				loadingFloat?: boolean;
				timer: NodeJS.Timeout;
		  }
		| undefined;
	const exited = new Promise<void>((done) => child.once("close", () => done()));
	const control = effectProtocol
		? portraitWorkerControl({ stop, timeoutMs })
		: undefined;
	function frameTimer({
		phase,
		deadline,
	}: {
		phase: string;
		deadline: number;
	}) {
		return setTimeout(
			() => stop(new Error(`Independent skin ${phase} timed out.`)),
			deadline
		);
	}
	function stop(error: Error) {
		failed ??= error;
		control?.fail({ error: failed });
		if (pending) {
			clearTimeout(pending.timer);
			pending.reject(failed);
			pending = undefined;
		}
		if (child.exitCode === null && !child.killed) child.kill("SIGKILL");
	}
	child.stderr.on("data", (chunk: Buffer) => {
		stderr = (stderr + chunk.toString()).slice(-1024);
	});
	child.on("error", stop);
	child.stdin.on("error", stop);
	child.stdout.on("error", stop);
	child.stderr.on("error", stop);
	child.on("close", () =>
		stop(
			new Error(
				"Independent mask worker exited. " + stderr.trim().split("\n").at(-1)
			)
		)
	);
	child.stdout.on("data", (chunk: Buffer) => {
		try {
			if (control?.receive({ chunk })) return;
			if (!pending) throw new Error("Unexpected independent mask output.");
			buffer.append({ chunk });
			if (!pending.dimensions) {
				let header = buffer.read({ size: HEADER_BYTES });
				if (!header) return;
				// The first motion refresh loads a second model after the integer mask.
				if (header.equals(FLOAT_LOAD)) {
					if (!deferredSkin || !ready || pending.loadingFloat)
						throw new Error("Unexpected skin model load.");
					pending.loadingFloat = true;
					if (timeoutMs === undefined) {
						clearTimeout(pending.timer);
						pending.timer = frameTimer({
							phase: "float startup",
							deadline: STARTUP_TIMEOUT_MS,
						});
					}
					header = buffer.read({ size: HEADER_BYTES });
					if (!header) return;
				}
				if (backend === "v50" && header.equals(UNSUPPORTED_V50_FRAME)) {
					if (buffer.read({ size: 1 }))
						throw new Error("Excess independent mask bytes.");
					clearTimeout(pending.timer);
					pending.reject(
						new Error(
							"Unsupported v5.0 frame aspect ratio. Use a 16:9 or 9:16 frame for a 224x128 or 128x224 skin mask."
						)
					);
					pending = undefined;
					return;
				}
				pending.dimensions = decodeMaskHeader({
					header,
					sky: backend === "sky",
					video,
					portraitEffect,
				});
				const { width, height } = pending.dimensions;
				if (backend === "v50" && Math.max(width, height) !== 224)
					throw new Error("Invalid v5.0 skin mask dimensions.");
			}
			const { width, height } = pending.dimensions;
			const area = width * height;
			const bytes = buffer.read({ size: area + regionBytes });
			if (!bytes) return;
			if (buffer.read({ size: 1 }))
				throw new Error("Excess independent mask bytes.");
			const bounds = region
				? {
						subjectBounds: decodePortraitRegion({
							bytes: bytes.subarray(area),
							width,
							height,
						}),
					}
				: {};
			clearTimeout(pending.timer);
			ready = true;
			pending.resolve({
				width,
				height,
				orientation: scene ? "top-left" : "bottom-left",
				bytes: new Uint8Array(bytes.subarray(0, area)),
				...bounds,
			});
			pending = undefined;
		} catch (error) {
			stop(error instanceof Error ? error : new Error(String(error)));
		}
	});
	return {
		initialized: control?.ready,
		async reset() {
			if (failed) throw failed;
			if (
				!control ||
				camera ||
				!ready ||
				pending ||
				waitingForReady ||
				control.busy
			)
				throw new Error("Cannot reset an inactive portrait worker.");
			const response = control.reset();
			child.stdin.write(Buffer.alloc(HEADER_BYTES));
			await response;
			if (failed) throw failed;
			ready = false;
		},
		setIdle({ idle }: { idle: boolean }) {
			const method = idle ? "unref" : "ref";
			child[method]();
			for (const stream of [child.stdin, child.stdout, child.stderr])
				(stream as Partial<Socket>)[method]?.();
		},
		get failed() {
			return Boolean(failed);
		},
		async dispose() {
			stop(new Error("Independent skin worker disposed."));
			await exited;
		},
		async render({
			rgba,
			width,
			height,
		}: Pick<IndependentFilterRequest, "rgba" | "width" | "height">) {
			if (failed) throw failed;
			if (pending || waitingForReady || (ready && control?.busy))
				throw new Error("Independent skin worker is busy.");
			if (
				!Number.isSafeInteger(width) ||
				!Number.isSafeInteger(height) ||
				Math.min(width, height) < 1 ||
				Math.max(width, height) > 4096 ||
				width * height > 1920 * 1080 ||
				!(rgba instanceof Uint8Array) ||
				rgba.length !== width * height * 4
			)
				throw new Error("Invalid filter RGBA frame.");
			const start = performance.now();
			if (control?.busy) {
				waitingForReady = true;
				try {
					await control.ready;
				} finally {
					waitingForReady = false;
				}
				if (failed) throw failed;
			}
			const header = Buffer.alloc(HEADER_BYTES);
			header.writeUInt32LE(width, 0);
			header.writeUInt32LE(height, 4);
			const phase = ready ? "inference" : control ? "first frame" : "startup";
			const deadline =
				timeoutMs === undefined
					? ready
						? FRAME_TIMEOUT_MS
						: STARTUP_TIMEOUT_MS
					: Math.max(1, timeoutMs - (performance.now() - start));
			return new Promise<SkinMaskFrame>((resolveFrame, reject) => {
				pending = {
					resolve: resolveFrame,
					reject,
					timer: frameTimer({ phase, deadline }),
				};
				child.stdin.write(header);
				child.stdin.write(rgba);
			});
		},
	};
}

export function createIndependentSkinMaskSource({
	profile,
	maskProvider,
}: {
	profile: IndependentGraphProfile;
	maskProvider?: FilterSkinProvider;
}): SkinMaskSource {
	const provider = skinProfileProvider({ ...profile, maskProvider });
	if (!provider || provider === "jianying-local-skin-v1")
		throw new Error(
			"Install Filter Skin Masks v5.1 in Local Models or configure an explicit backend."
		);
	return createSequencedSkinMaskSource({
		provider,
		async open() {
			const short = await resolveSkinBlit({ profile, maskProvider: provider });
			return startSkinWorker({
				short,
				backend: workerBackends[provider],
				swing: usesSwingGrain(profile),
				warmSwing: profile.dualLut?.emptySaliency,
				maskProvider: provider,
			});
		},
	});
}
