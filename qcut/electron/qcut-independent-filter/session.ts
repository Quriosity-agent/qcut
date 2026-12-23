import { modelWorkerEnvironment } from "../model-manager/worker-environment.js";
import { createIndependentSkinMaskSource } from "./independent-skin-mask.js";
import {
	filterSkinProvider,
	type FilterSkinProvider,
} from "./skin-provider.js";
import { createSceneMaskSource } from "./scene-mask-source.js";
import { createSteamDecoder } from "./steam-sequence.js";
import { spawn } from "node:child_process";
import { parseFilterLabRenderLocalEffectRequest } from "../jianying-filter/jianying-filter-lab-request.js";
import {
	loadIndependentFogLut,
	validateIndependentFilterIdentity,
} from "./assets.js";
import { usesSwingGrain } from "./graph-profiles.js";
import { resolveIndependentFilterHost } from "./bridge.js";
import { FilterResponseBuffer } from "./response-buffer.js";
import {
	createLocalSkinMaskSource,
	encodeSkinMask,
	type SkinMaskSource,
} from "./skin-mask-source.js";
import { encodeIndependentCube, type IndependentCube } from "./lut-data.js";
import {
	encodeIndependentGraph,
	type IndependentGraphData,
} from "./graph-data.js";
import {
	QCUT_FOG_PROVIDER,
	QCUT_LUT_PROVIDER,
	QCUT_GRAPH_PROVIDER,
	QCUT_FOG_RESOURCE,
	QCUT_FOG_VERSION,
	type IndependentFilterRequest,
	type IndependentFilterResult,
	type IndependentFilterIdentity,
} from "./contract.js";

export interface IndependentFilterSession {
	render: (
		request: IndependentFilterRequest
	) => Promise<IndependentFilterResult>;
	dispose: () => Promise<void>;
}

type SessionOptions =
	| { lutPath: string; cube?: never; graph?: never; identity?: never }
	| {
			graph: IndependentGraphData;
			identity: IndependentFilterIdentity;
			cube?: never;
			lutPath?: never;
	  }
	| {
			cube: IndependentCube;
			identity: IndependentFilterIdentity;
			lutPath?: never;
			graph?: never;
	  };

function sessionMaskSource({
	graph,
	maskProvider,
}: {
	graph?: IndependentGraphData;
	maskProvider?: FilterSkinProvider;
}) {
	if (graph?.profile.kind === "portrait-dual-lut")
		return createSceneMaskSource({ kind: "portrait", short: 360 });
	if (graph?.profile.kind === "polarizer")
		return createSceneMaskSource({ kind: "portrait", short: 192 });
	if (!graph?.profile.dualLut) return;
	const { profile } = graph;
	const provider =
		maskProvider ??
		filterSkinProvider({ skinModel: graph.profile.dualLut.skinModel });
	return provider === "jianying-local-skin-v1"
		? createLocalSkinMaskSource({ profile })
		: createIndependentSkinMaskSource({ profile, maskProvider: provider });
}

export async function createIndependentFilterSession(
	options: SessionOptions & {
		maskSource?: SkinMaskSource;
		maskProvider?: FilterSkinProvider;
	}
): Promise<IndependentFilterSession> {
	const identity = {
		...(options.identity ?? {
			resourceId: QCUT_FOG_RESOURCE,
			version: QCUT_FOG_VERSION,
		}),
	};
	const cubeSize = options.graph?.cube.size ?? options.cube?.size;
	if (
		options.graph &&
		(options.graph.profile.resourceId !== identity.resourceId ||
			options.graph.profile.version !== identity.version)
	)
		throw new Error("Graph data does not match the requested filter identity.");
	const graphMode = Boolean(options.graph);
	const portrait =
		options.graph?.profile.kind === "portrait-dual-lut" ||
		options.graph?.profile.kind === "polarizer";
	if (portrait && (options.maskProvider || options.maskSource?.provider))
		throw new Error("Portrait LUTs require a person matte.");
	if (options.maskSource && !portrait && !options.graph?.profile.dualLut)
		throw new Error("A skin mask source requires a dual LUT graph.");
	const maskSource = options.maskSource ?? sessionMaskSource(options);
	const provider = options.graph
		? QCUT_GRAPH_PROVIDER
		: options.cube
			? QCUT_LUT_PROVIDER
			: QCUT_FOG_PROVIDER;
	const lutData = options.graph
		? encodeIndependentGraph({ graph: options.graph })
		: options.cube
			? encodeIndependentCube({ cube: options.cube })
			: loadIndependentFogLut({ filePath: options.lutPath });
	const animatedGrain =
		options.graph?.profile.kind === "vinyl-grain" ||
		usesSwingGrain({ dualLut: options.graph?.profile.dualLut });
	const steam = options.graph?.sequence
		? createSteamDecoder({ sequence: options.graph.sequence })
		: undefined;
	const [host, lut] = await Promise.all([
		resolveIndependentFilterHost(),
		lutData,
	]);
	const child = spawn(
		host,
		cubeSize ? [graphMode ? "--graph" : "--cube", String(cubeSize)] : [],
		{
			stdio: ["pipe", "pipe", "pipe"],
			env: {
				...modelWorkerEnvironment(),
				DYLD_LIBRARY_PATH: "",
				DYLD_INSERT_LIBRARIES: "",
				DYLD_FRAMEWORK_PATH: "",
			},
		}
	);
	let failure: Error | undefined;
	let stderr = "";
	const buffered = new FilterResponseBuffer({
		maximumBytes: 1920 * 1080 * 4 + 4,
	});
	let waiting:
		| {
				size: number;
				resolve: (bytes: Buffer) => void;
				reject: (error: Error) => void;
				timer: NodeJS.Timeout;
		  }
		| undefined;
	let closed = false;
	let queued = 0;
	let tail: Promise<unknown> = Promise.resolve();
	let resolveExit: () => void = () => {};
	const exited = new Promise<void>((resolve) => {
		resolveExit = resolve;
	});
	const reject = (error: Error) => {
		failure ??= error;
		buffered.clear();
		if (waiting) {
			clearTimeout(waiting.timer);
			waiting.reject(error);
			waiting = undefined;
		}
	};
	const consume = () => {
		if (!waiting) return;
		const bytes = buffered.read({ size: waiting.size });
		if (!bytes) return;
		const current = waiting;
		waiting = undefined;
		clearTimeout(current.timer);
		current.resolve(bytes);
	};
	const read = ({ size }: { size: number }) =>
		new Promise<Buffer>((resolve, rejectRead) => {
			if (failure || closed) {
				rejectRead(failure ?? new Error("QCut Metal session is closed."));
				return;
			}
			if (waiting) {
				rejectRead(new Error("Overlapping Metal protocol reads."));
				return;
			}
			const timer = setTimeout(() => {
				reject(new Error(`QCut Metal timed out. ${stderr}`));
				child.kill("SIGKILL");
			}, 20_000);
			waiting = { size, resolve, reject: rejectRead, timer };
			consume();
		});
	child.stderr.on("data", (chunk: Buffer) => {
		stderr = (stderr + chunk.toString()).slice(-4096);
	});
	child.stdout.on("data", (chunk: Buffer) => {
		if (failure || closed) return;
		try {
			buffered.append({ chunk });
		} catch (error) {
			reject(error instanceof Error ? error : new Error(String(error)));
			child.kill("SIGKILL");
			return;
		}
		consume();
	});
	child.on("error", (error) => {
		reject(error);
		resolveExit();
	});
	child.stdin.on("error", reject);
	child.on("close", (code) => {
		reject(new Error(`QCut Metal host closed (${code}). ${stderr}`));
		resolveExit();
	});
	const write = ({ bytes }: { bytes: Uint8Array }) =>
		new Promise<void>((resolve, rejectWrite) => {
			child.stdin.write(bytes, (error) =>
				error ? rejectWrite(error) : resolve()
			);
		});
	const dispose = async () => {
		if (!closed) {
			closed = true;
			reject(new Error("QCut Metal session disposed."));
			child.kill("SIGKILL");
		}
		const independentMask =
			maskSource &&
			(portrait ||
				(maskSource.provider &&
					maskSource.provider !== "jianying-local-skin-v1"));
		if (independentMask) await maskSource.dispose();
		await exited;
		await tail;
		if (!independentMask) await maskSource?.dispose();
	};
	try {
		const response = read({ size: 4 });
		const [, ready] = await Promise.all([write({ bytes: lut }), response]);
		const protocol = animatedGrain
			? 0x51464d35
			: steam
				? 0x51464d34
				: maskSource
					? 0x51464d33
					: 0x51464d31;
		if (ready.readUInt32LE() !== protocol)
			throw new Error("Unsupported Metal host protocol.");
	} catch (error) {
		await dispose();
		throw error;
	}
	return {
		dispose,
		render(request) {
			try {
				if (
					request.resourceId !== identity.resourceId ||
					request.version !== identity.version
				)
					throw new Error(
						"Independent frame does not match the loaded LUT version."
					);
				if (!cubeSize) validateIndependentFilterIdentity(request);
				parseFilterLabRenderLocalEffectRequest({ request });
				if (closed || failure)
					throw failure ?? new Error("QCut Metal session is closed.");
				if (queued >= 8) throw new Error("QCut Metal render queue is full.");
			} catch (error) {
				return Promise.reject(error);
			}
			queued += 1;
			const { width, height, intensity } = request;
			const input = new Uint8Array(request.rgba);
			const snapshot = { ...request, rgba: input };
			const operation = tail
				.then(async (): Promise<IndependentFilterResult> => {
					if (failure || closed)
						throw failure ?? new Error("QCut Metal session is closed.");
					const auxiliary = maskSource
						? encodeSkinMask({
								mask:
									intensity === 0
										? {
												width: 1,
												height: 1,
												bytes: new Uint8Array(1),
												orientation: "bottom-left",
											}
										: await maskSource.render(snapshot),
							})
						: steam && Math.fround(intensity / 100) > 0
							? await steam({
									timestampSeconds: snapshot.timestampSeconds ?? 0,
								})
							: new Uint8Array();
					if (failure || closed)
						throw failure ?? new Error("QCut Metal session is closed.");
					const header = Buffer.alloc(12);
					header.writeUInt32LE(width, 0);
					header.writeUInt32LE(height, 4);
					const strength = animatedGrain
						? Number((intensity / 100).toFixed(6))
						: intensity / 100;
					header.writeFloatLE(strength, 8);
					const parts = [header, input, auxiliary];
					if (animatedGrain) {
						const seconds = Buffer.alloc(4);
						// Sub-microsecond differences change the phase of the grain.
						seconds.writeFloatLE(
							Math.round((snapshot.timestampSeconds ?? 0) * 1e6) / 1e6
						);
						parts.push(seconds);
					}
					const response = read({ size: input.length });
					const [, rgba] = await Promise.all([
						write({ bytes: Buffer.concat(parts) }),
						response,
					]);
					return {
						provider,
						resourceId: identity.resourceId,
						width,
						height,
						rgba: new Uint8Array(rgba),
						...(maskSource && !portrait
							? {
									maskProvider:
										maskSource.provider ?? ("jianying-local-skin-v1" as const),
								}
							: {}),
					};
				})
				.finally(() => {
					queued -= 1;
				});
			tail = operation.catch(() => {});
			return operation;
		},
	};
}

export function createIndependentFrameRequest({
	rgba,
	width,
	height,
	intensity,
}: {
	rgba: Uint8Array;
	width: number;
	height: number;
	intensity: number;
}): IndependentFilterRequest {
	return {
		rgba,
		width,
		height,
		intensity,
		resourceId: QCUT_FOG_RESOURCE,
		version: QCUT_FOG_VERSION,
	};
}
