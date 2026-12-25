import { spawn } from "node:child_process";
import { accessSync, constants, existsSync, lstatSync } from "node:fs";
import { join, resolve } from "node:path";
import { independentBeautyEnvironment } from "../beauty-lab/beauty-lab-runtime-environment.js";
import { filterExecutionPaths } from "../qcut-independent-filter/skin-provider.js";
import type { FacePropSample } from "./face-prop-transform.js";

const LANDMARK_BYTES = 216 * 4;
const CAMERA_BYTES = LANDMARK_BYTES + 12 * 4;
const artifacts = [
	["body-face-video-policy-v1.json", 752],
	["face-detector-dynamic.onnx", 1749659],
	["face-align-120.onnx", 2460958],
	["face-align-160.onnx", 2451456],
	["alignment-assets-v1.npz", 2286],
] as const;

export function landmarkPaths() {
	const resources = (process as NodeJS.Process & { resourcesPath?: string })
		.resourcesPath;
	const worker = "independent-beauty/research/effect_face_worker.py";
	const script = [
		...(resources ? [join(resources, worker)] : []),
		resolve(__dirname, "../../research", worker),
		resolve(__dirname, "../../../research", worker),
	].find((file) => existsSync(file));
	if (!script) return;
	try {
		const { python, runtimeRoot } = filterExecutionPaths({
			environment: process.env,
		});
		const root = join(runtimeRoot, "research");
		accessSync(python, constants.X_OK);
		for (const [name, size] of artifacts) {
			const file = lstatSync(join(root, name));
			if (!file.isFile() || file.size !== size) return;
		}
		return { python, script, root };
	} catch {
		return;
	}
}

export function decodeLandmarks({
	bytes,
}: {
	bytes: Buffer;
}): FacePropSample | null {
	if (bytes.length !== LANDMARK_BYTES && bytes.length !== CAMERA_BYTES)
		throw new Error("Unexpected effect landmark size.");
	if (bytes.readFloatLE(0) === 0 && bytes.every((v) => v === 0)) return null;
	const values = Array.from({ length: bytes.length / 4 }, (_, i) =>
		bytes.readFloatLE(4 * i)
	);
	if (values[0] !== 1 || !values.every(Number.isFinite))
		throw new Error("Invalid effect face pose.");
	const transform = values.slice(216);
	return {
		...(transform.some((value) => value !== 0) ? { camera: transform } : {}),
		points: Array.from({ length: 106 }, (_, i) => ({
			x: values[2 * i + 1],
			y: values[2 * i + 2],
		})),
		yaw: values[213],
		pitch: values[214],
		roll: values[215],
	};
}

export function startLandmarks({
	cameraLibrary,
	width,
	height,
	signal,
	paths = landmarkPaths(),
	initialFrame = "native",
	lumi = false,
	timeoutMs,
}: {
	width: number;
	height: number;
	signal: AbortSignal;
	paths?: ReturnType<typeof landmarkPaths>;
	initialFrame?: "native" | "timeline";
	lumi?: boolean;
	timeoutMs?: number;
	cameraLibrary?: string;
}) {
	signal.throwIfAborted();
	if (!paths)
		throw new Error(
			"Install the independent beauty runtime to enable face effects."
		);
	const camera = existsSync(join(paths.root, "effect-face-camera-v1.npz"));
	const packetSize = camera ? CAMERA_BYTES : LANDMARK_BYTES;
	const child = spawn(
		paths.python,
		[
			"-B",
			"-s",
			paths.script,
			String(width),
			String(height),
			paths.root,
			initialFrame,
			...(camera ? ["--face-camera"] : []),
			...(camera && cameraLibrary ? ["--camera-library", cameraLibrary] : []),
			...(lumi ? ["--lumi-face"] : []),
		],
		{
			stdio: ["pipe", "pipe", "ignore"],
			env: independentBeautyEnvironment({ environment: process.env }),
		}
	);
	const closed = new Promise<void>((resolve) =>
		child.once("close", () => resolve())
	);
	let failure: Error | undefined;
	let request:
		| {
				resolve: (face: FacePropSample | null) => void;
				reject: (error: Error) => void;
				timer: ReturnType<typeof setTimeout>;
		  }
		| undefined;
	const bytes = Buffer.alloc(packetSize);
	let offset = 0;
	let ready = false;
	function abort() {
		stop(new Error("Effect landmark worker cancelled."));
	}
	function stop(error: Error) {
		if (failure) return;
		failure = error;
		signal.removeEventListener("abort", abort);
		if (request) {
			clearTimeout(request.timer);
			request.reject(error);
			request = undefined;
		}
		child.kill("SIGKILL");
	}
	signal.addEventListener("abort", abort, { once: true });
	child.once("error", stop);
	child.stdin.on("error", stop);
	child.stdout.on("error", stop);
	child.once("close", () => stop(new Error("Effect landmark worker exited.")));
	child.stdout.on("data", (chunk: Buffer) => {
		if (!request || offset + chunk.length > packetSize)
			return stop(new Error("Excess effect landmark bytes."));
		offset += chunk.copy(bytes, offset);
		if (offset !== packetSize) return;
		try {
			const face = decodeLandmarks({ bytes });
			ready = true;
			clearTimeout(request.timer);
			request.resolve(face);
			request = undefined;
		} catch (error) {
			stop(error instanceof Error ? error : new Error(String(error)));
		}
	});
	return {
		async read({ input }: { input: Uint8Array }) {
			if (failure) throw failure;
			if (request) throw new Error("Effect landmark worker is busy.");
			if (input.length !== width * height * 4)
				throw new Error("Invalid effect face input.");
			offset = 0;
			return new Promise<FacePropSample | null>((resolve, reject) => {
				const timer = setTimeout(
					() => stop(new Error("Effect landmark timeout.")),
					timeoutMs ?? (ready ? 30000 : 120000)
				);
				request = { resolve, reject, timer };
				child.stdin.write(input);
			});
		},
		close() {
			stop(new Error("Effect landmarks closed."));
			return closed;
		},
	};
}
