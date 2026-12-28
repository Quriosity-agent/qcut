import { dirname, join } from "node:path";
import { lstatSync } from "node:fs";
import {
	alignmentFiles,
	decodeLandmarks,
	CAMERA_BYTES,
	landmarkPaths,
} from "./effect-landmarks.js";
import { createTrackerPool } from "./landmark-pool.js";
import { validVisionSize } from "./landmark-frame.js";
import {
	managedTrackerRoot,
	trackerFiles,
	trackerScript,
	visionFileIdentity,
} from "./tracker-paths.js";

export const headSize = 128;
const maskStart = CAMERA_BYTES + 6 * Float32Array.BYTES_PER_ELEMENT;
export const headPacketBytes = maskStart + headSize * headSize;
const { acquireLandmarks } = createTrackerPool();

export function headPaths() {
	const paths = landmarkPaths({ baseAlignment: true });
	const script = trackerScript({ name: "effect_head_worker" });
	if (!paths?.faceRoot || !script) return;
	try {
		const root = managedTrackerRoot({ feature: "effect-head" });
		if (!root) return;
		const helper = join(dirname(script), "effect_head.py");
		if (!lstatSync(helper).isFile()) return;
		const faceRoot = paths.faceRoot;
		const files = [
			paths.python,
			script,
			helper,
			paths.script,
			...alignmentFiles.map(([name]) => join(paths.root, name)),
			join(paths.root, "face-detector-dynamic.onnx"),
			...trackerFiles({ feature: "effect-face" }).map(({ name }) =>
				join(faceRoot, name)
			),
			...trackerFiles({ feature: "effect-head" }).map(({ name }) =>
				join(root, name)
			),
		];
		return {
			python: paths.python,
			root: paths.root,
			script,
			flags: ["--effect-models", paths.faceRoot, "--head-models", root],
			key: files.map((file) => visionFileIdentity({ file })),
		};
	} catch {
		return;
	}
}

export function decodeHead({ bytes }: { bytes: Buffer }) {
	if (bytes.length !== headPacketBytes)
		throw new Error("Invalid head segmentation packet size.");
	const face = decodeLandmarks({ bytes: bytes.subarray(0, CAMERA_BYTES) });
	if (!face) {
		if (bytes.subarray(CAMERA_BYTES).some((value) => value !== 0))
			throw new Error("Head segmentation without a face.");
		return null;
	}
	const affine = Array.from({ length: 6 }, (_, i) =>
		bytes.readFloatLE(CAMERA_BYTES + i * 4)
	);
	const [a, b, , d, e] = affine;
	if (!affine.every(Number.isFinite) || a * e - b * d === 0)
		throw new Error("Invalid head segmentation transform.");
	return { ...face, head: { affine, alpha: bytes.subarray(maskStart) } };
}

export function startHead({
	cameraLibrary,
	...options
}: {
	width: number;
	height: number;
	signal: AbortSignal;
	cameraLibrary?: string;
}) {
	const paths = headPaths();
	if (!paths) throw new Error("Install effect-head in Model Manager.");
	return startHeadCapture({
		...options,
		paths: {
			...paths,
			flags: [
				...paths.flags,
				"--face-camera",
				...(cameraLibrary ? ["--camera-library", cameraLibrary] : []),
			],
			key: [
				...paths.key,
				...(cameraLibrary ? [visionFileIdentity({ file: cameraLibrary })] : []),
			],
		},
		packetSize: headPacketBytes,
		decode: decodeHead,
	});
}

export function startHeadCapture<T>({
	width,
	height,
	signal,
	paths,
	packetSize,
	decode,
}: {
	width: number;
	height: number;
	signal: AbortSignal;
	paths: NonNullable<ReturnType<typeof headPaths>>;
	packetSize: number;
	decode: ({ bytes }: { bytes: Buffer }) => T;
}) {
	signal.throwIfAborted();
	if (!validVisionSize({ width, height }))
		throw new Error("Invalid head capture dimensions.");
	const { python, script, root, flags, key } = paths;
	// Head capture uses a 720px short side. The face-only sampler targets 360px.
	const worker = acquireLandmarks({
		python,
		args: ["-B", "-s", script, root, String(width), String(height), ...flags],
		signal,
		key: JSON.stringify([width, height, key, flags]),
		packetSize,
		compact: false,
	});
	return {
		close: worker.close,
		async read({ input }: { input: Uint8Array }) {
			try {
				if (input.byteLength !== width * height * 4)
					throw new Error("Invalid head capture frame.");
				return decode({ bytes: await worker.read({ input }) });
			} catch (error) {
				worker.abort();
				throw error;
			}
		},
	};
}
