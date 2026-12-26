import {
	accessSync,
	constants,
	existsSync,
	lstatSync,
	statSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { artifactName } from "../model-manager/cache.js";
import { packEntries } from "../model-manager/manager.js";
import { managedFeaturePath } from "../model-manager/paths.js";
import { landmarkSampler } from "./landmark-frame.js";
import { acquireLandmarks, primeLandmarks } from "./landmark-pool.js";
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

const facePack = packEntries({ feature: "effect-face" }).map((entry) => ({
	name: artifactName({ entry }),
	bytes: entry.bytes,
}));

function managedFaceRoot() {
	const root = managedFeaturePath({ feature: "effect-face" });
	const dir = lstatSync(root, { throwIfNoEntry: false });
	if (!dir) return;
	if (!dir.isDirectory()) throw new Error("Invalid effect model directory.");
	// The worker verifies the contents before inference. Never mix packs during replacement.
	for (const { name, bytes } of facePack) {
		const file = lstatSync(join(root, name));
		if (!file.isFile() || file.size !== bytes)
			throw new Error("Incomplete effect model pack.");
	}
	return root;
}

export function visionFileIdentity({ file }: { file: string }) {
	const entry = lstatSync(file, { bigint: true, throwIfNoEntry: false });
	const info = entry?.isSymbolicLink()
		? statSync(file, { bigint: true, throwIfNoEntry: false })
		: entry;
	return [
		file,
		entry?.ino,
		entry?.ctimeNs,
		info?.dev,
		info?.ino,
		info?.size,
		info?.ctimeNs,
	].join("|");
}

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
		const faceRoot = managedFaceRoot();
		return { python, script, root, ...(faceRoot ? { faceRoot } : {}) };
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

export function decodeMultiFace({
	bytes,
}: {
	bytes: Buffer;
}): FacePropSample | null {
	const size = bytes.length / 2;
	if (size !== LANDMARK_BYTES && size !== CAMERA_BYTES)
		throw new Error("Unexpected multi-face packet size.");
	const first = decodeLandmarks({ bytes: bytes.subarray(0, size) });
	const secondary = decodeLandmarks({ bytes: bytes.subarray(size) });
	if (!secondary) return first;
	if (!first) throw new Error("Missing primary face.");
	return { ...first, secondary };
}

type Paths = NonNullable<ReturnType<typeof landmarkPaths>>;

function runtime({
	paths,
	cameraLibrary,
}: {
	paths: Paths;
	cameraLibrary?: string;
}) {
	const models = paths.faceRoot ?? paths.root;
	const camera = existsSync(join(models, "effect-face-camera-v1.npz"));
	const captureFlags = [
		"--managed-frames",
		...(paths.faceRoot ? ["--effect-models", paths.faceRoot] : []),
	];
	const flags = [
		...captureFlags,
		...(camera ? ["--face-camera"] : []),
		...(camera && cameraLibrary ? ["--camera-library", cameraLibrary] : []),
	];
	const files = [
		paths.python,
		paths.script,
		...artifacts.map(([name]) => join(paths.root, name)),
		...facePack.map(({ name }) => join(models, name)),
		...(camera && cameraLibrary ? [cameraLibrary] : []),
	];

	const key = JSON.stringify([
		flags,
		files.map((file) => visionFileIdentity({ file })),
	]);
	return { camera, key, flags, captureFlags };
}

export function prepareLandmarks({
	cameraLibrary,
	paths = landmarkPaths(),
}: {
	cameraLibrary?: string;
	paths?: Paths;
}) {
	if (!paths) return;
	const { key, flags } = runtime({ paths, cameraLibrary });
	primeLandmarks({
		python: paths.python,
		args: [
			"-B",
			"-s",
			paths.script,
			"0",
			"0",
			paths.root,
			"--await-layout",
			...flags,
		],
		key,
	});
}

export function startLandmarks({
	cameraLibrary,
	width,
	height,
	signal,
	paths = landmarkPaths(),
	initialFrame = "native",
	lumi = false,
	continuousDetection = false,
	multiFace = false,
	landmarksOnly = false,
	timeoutMs,
}: {
	width: number;
	height: number;
	signal: AbortSignal;
	paths?: ReturnType<typeof landmarkPaths>;
	initialFrame?: "native" | "timeline";
	lumi?: boolean;
	continuousDetection?: boolean;
	multiFace?: boolean;
	landmarksOnly?: boolean;
	timeoutMs?: number;
	cameraLibrary?: string;
}) {
	signal.throwIfAborted();
	if (!paths)
		throw new Error(
			"Install the independent beauty runtime to enable face effects."
		);
	const {
		camera,
		key: runtimeKey,
		flags,
		captureFlags,
	} = runtime({ paths, cameraLibrary });
	const skipCamera = camera && landmarksOnly;
	const packetSize =
		(camera && !landmarksOnly ? CAMERA_BYTES : LANDMARK_BYTES) *
		(multiFace ? 2 : 1);
	if (
		![width, height].every((v) => Number.isInteger(v) && v > 0 && v <= 4096) ||
		width * height > 1920 * 1080
	)
		throw new Error("Invalid effect face dimensions.");
	const args = [
		"-B",
		"-s",
		paths.script,
		String(width),
		String(height),
		paths.root,
		initialFrame,
		...(skipCamera ? captureFlags : flags),
		...(lumi ? ["--lumi-face"] : []),
		...(multiFace ? ["--multi-face"] : []),
		...(continuousDetection && !lumi ? ["--continuous-detection"] : []),
	];
	const key = JSON.stringify([args, runtimeKey]);
	// The deferred worker reads two little-endian dimensions and the capture mode before its first frame.
	const layout = Buffer.alloc(5);
	layout.writeUInt16LE(width);
	layout.writeUInt16LE(height, 2);
	layout[4] =
		Number(initialFrame === "timeline") |
		(lumi ? 2 : continuousDetection ? 4 : 0) |
		(multiFace ? 8 : 0) |
		(skipCamera ? 16 : 0);
	const sample = landmarkSampler({ width, height, lumi, multiFace });
	const worker = acquireLandmarks({
		capture: { key: runtimeKey, layout },
		python: paths.python,
		args,
		key,
		signal,
		packetSize,
		timeoutMs,
		compact: !!sample,
	});
	let busy = false;
	return {
		close: worker.close,
		async read({ input }: { input: Uint8Array }) {
			if (busy) throw new Error("Effect landmark worker is busy.");
			if (!(input instanceof Uint8Array) || input.length !== width * height * 4)
				throw new Error("Invalid effect face input.");
			busy = true;
			try {
				const bytes = await worker.read({
					input: sample ? sample({ input }) : input,
				});
				signal.throwIfAborted();
				return multiFace
					? decodeMultiFace({ bytes })
					: decodeLandmarks({ bytes });
			} catch (error) {
				worker.abort();
				throw error;
			} finally {
				busy = false;
			}
		},
	};
}
