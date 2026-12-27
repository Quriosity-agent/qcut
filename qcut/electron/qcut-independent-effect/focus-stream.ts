import { existsSync, lstatSync } from "node:fs";
import { join, dirname } from "node:path";
import {
	alignmentPaths,
	alignmentFiles,
	decodeLandmarks,
	decodeTrackedFaces,
	TRACKED_LANDMARK_BYTES,
	LANDMARK_BYTES,
	CAMERA_BYTES,
} from "./effect-landmarks.js";
import { createTrackerPool } from "./landmark-pool.js";
import { landmarkSampler } from "./landmark-frame.js";
import {
	managedTrackerRoot,
	trackerFiles,
	visionFileIdentity,
} from "./tracker-paths.js";
import type { FollowFace } from "./follow-crop.js";

const { acquireLandmarks } = createTrackerPool();
import { meshLayout, vertexCount } from "./tint-surface.js";
const SUBJECTS = 5;
const ROW_BYTES = 5 * Float32Array.BYTES_PER_ELEMENT;
const PACKET_SIZE = SUBJECTS * ROW_BYTES;

export function focusPaths({
	eyes = false,
	lumiFill = false,
	mesh = eyes || lumiFill,
	detail = mesh,
}: {
	detail?: boolean;
	lumiFill?: boolean;
	mesh?: boolean;
	eyes?: boolean;
} = {}) {
	if ((mesh && !detail) || (eyes && !mesh) || (lumiFill && (!mesh || eyes)))
		return;
	const paths = alignmentPaths({ includeDetector: lumiFill });
	if (!paths) return;
	const { script, root } = paths;
	const detector = join(dirname(script), "effect_focus.py");
	if (!existsSync(detector)) return;
	try {
		const feature = detail ? "effect-detail" : "effect-focus";
		const modelRoot = managedTrackerRoot({ feature });
		if (!modelRoot) return;
		const files = [
			detector,
			...trackerFiles({ feature }).map(({ name }) => join(modelRoot, name)),
		];
		if (!detail)
			return { ...paths, files, flags: ["--focus-models", modelRoot] };
		const faceRoot = managedTrackerRoot({ feature: "effect-face" });
		const refinement = join(dirname(script), "effect_detail.py");
		const means = join(root, "extra-means-v1.npz");
		if (!faceRoot || !existsSync(refinement) || !lstatSync(means).isFile())
			return;
		files.push(
			refinement,
			means,
			...trackerFiles({ feature: "effect-face" }).map(({ name }) =>
				join(faceRoot, name)
			)
		);
		const flags = ["--detail-models", modelRoot, "--effect-models", faceRoot];
		if (mesh) {
			if (lumiFill) files.push(join(root, "face-detector-dynamic.onnx"));
			const directory = managedTrackerRoot({ feature: "effect-mesh" });
			const module = join(dirname(script), "effect_mesh.py");
			const dependencies = eyes
				? ["eye_support.py", "eye_trig.py"].map((name) =>
						join(dirname(script), name)
					)
				: [join(root, "lip-v1.npz")];
			if (
				!directory ||
				!lstatSync(module).isFile() ||
				!dependencies.every((file) => lstatSync(file).isFile())
			)
				return;
			files.push(
				module,
				...dependencies,
				...trackerFiles({ feature: "effect-mesh" }).map(({ name }) =>
					join(directory, name)
				)
			);
			flags.push("--mesh-models", directory);
			if (eyes) flags.push("--eye-surface");
		}
		return { ...paths, files, flags };
	} catch {
		return;
	}
}

export function decodeFocus({ bytes }: { bytes: Buffer }) {
	if (bytes.length !== PACKET_SIZE)
		throw new Error("Unexpected focus packet size.");
	const faces: FollowFace[] = [];
	for (let at = 0; at < PACKET_SIZE; at += ROW_BYTES) {
		const row = Array.from({ length: 5 }, (_, i) =>
			bytes.readFloatLE(at + i * 4)
		);
		if (row.every((value) => value === 0)) {
			if (!bytes.subarray(at + ROW_BYTES).every((value) => value === 0))
				throw new Error("Noncontiguous focus subjects.");
			break;
		}
		const [x, y, width, height, roll] = row;
		if (
			!row.every(Number.isFinite) ||
			x < 0 ||
			y > 1 ||
			width <= 0 ||
			height <= 0 ||
			Math.abs(roll) > Math.PI + 0.00001
		)
			throw new Error("Invalid focus subject.");
		faces.push({ x, y, width, height, roll });
	}
	return faces;
}

interface Capture {
	width: number;
	height: number;
	signal: AbortSignal;
}

export function decodeMesh({
	bytes,
	eyes = false,
	crowd = false,
}: {
	bytes: Buffer;
	eyes?: boolean;
	crowd?: boolean;
}) {
	const { vertices, slots, packetBytes } = meshLayout({ eyes, crowd });
	if (bytes.length !== packetBytes)
		throw new Error("Unexpected mesh packet size.");
	const present = bytes.readFloatLE(0);
	if (present === 0 && bytes.every((value) => value === 0)) return null;
	if (!Number.isInteger(present) || present < 1 || present > slots)
		throw new Error("Invalid mesh presence.");
	const length = vertices * present;
	if (bytes.subarray(4 + length * 8).some((value) => value !== 0))
		throw new Error("Unexpected inactive mesh data.");
	const points = Array.from({ length }, (_, i) => {
		const x = bytes.readFloatLE(4 + i * 8);
		const y = bytes.readFloatLE(8 + i * 8);
		if (!(Math.abs(x) <= 65536 && Math.abs(y) <= 65536))
			throw new Error("Invalid mesh point.");
		return { x, y };
	});
	return { points };
}

export function decodeMeshPose({
	bytes,
	eyes = false,
	crowd = false,
}: {
	bytes: Buffer;
	eyes?: boolean;
	crowd?: boolean;
}) {
	const size = meshLayout({ eyes, crowd }).packetBytes;
	if (bytes.length !== size + CAMERA_BYTES)
		throw new Error("Unexpected mesh pose packet size.");
	const mesh = decodeMesh({ bytes: bytes.subarray(0, size), eyes, crowd });
	const face = decodeLandmarks({ bytes: bytes.subarray(size) });
	if (!face && !mesh) return null;
	if (!face || !mesh) throw new Error("Inconsistent mesh pose presence.");
	return { ...face, ...(eyes ? { landmarks: face.points } : {}), ...mesh };
}

interface Projection {
	projection: "base" | "sprite" | "vertical";
	cameraLibrary?: string;
}

export function startSingleLandmarks({ width, height, signal }: Capture) {
	return startCapture({
		width,
		height,
		signal,
		detail: true,
		singleFace: true,
		packetSize: LANDMARK_BYTES,
		decode: decodeLandmarks,
	});
}

export function startDetailPose({
	width,
	height,
	signal,
	projection,
	cameraLibrary,
}: Capture & Projection) {
	return startCapture({
		width,
		height,
		signal,
		projection,
		cameraLibrary,
		detail: true,
		packetSize: CAMERA_BYTES,
		decode: decodeLandmarks,
	});
}

const warpBytes = meshLayout({ crowd: true }).packetBytes;
export function decodeWarpFill({ bytes }: { bytes: Buffer }) {
	if (bytes.length !== warpBytes + TRACKED_LANDMARK_BYTES)
		throw new Error("Unexpected warp fill packet size.");
	const mesh = decodeMesh({ bytes: bytes.subarray(0, warpBytes), crowd: true });
	const face = decodeTrackedFaces({ bytes: bytes.subarray(warpBytes) });
	if (!mesh && !face) return null;
	if (!mesh || !face || !!face.secondary !== mesh.points.length > vertexCount)
		throw new Error("Inconsistent warp slots.");
	return { ...face, landmarks: face.points, points: mesh.points };
}
export function startWarpFill(options: Capture) {
	return startCapture({
		...options,
		detail: true,
		mesh: true,
		crowd: true,
		lumiFill: true,
		warp: true,
		packetSize: warpBytes + TRACKED_LANDMARK_BYTES,
		decode: decodeWarpFill,
	});
}
export function startMesh({
	width,
	height,
	signal,
	projection,
	cameraLibrary,
	eyes = false,
	crowd = false,
	singleFace = false,
	lumiFill = false,
}: Capture &
	Partial<Projection> & {
		eyes?: boolean;
		crowd?: boolean;
		singleFace?: boolean;
		lumiFill?: boolean;
	}) {
	if (crowd && projection && !(lumiFill && projection === "base"))
		throw new Error("Crowd projection requires the Lumi fill base camera.");
	return startCapture({
		width,
		height,
		signal,
		detail: true,
		mesh: true,
		eyes,
		crowd,
		singleFace,
		lumiFill,
		projection,
		cameraLibrary,
		packetSize:
			meshLayout({ eyes, crowd }).packetBytes + (projection ? CAMERA_BYTES : 0),
		decode: ({ bytes }) =>
			projection
				? decodeMeshPose({ bytes, eyes, crowd })
				: decodeMesh({ bytes, eyes, crowd }),
	});
}

export function startFocus({
	detail = false,
	width,
	height,
	signal,
}: Capture & { detail?: boolean }) {
	return startCapture({
		width,
		height,
		signal,
		detail,
		packetSize: PACKET_SIZE,
		decode: decodeFocus,
	});
}

export function startCapture<T>({
	resolved,
	projection,
	cameraLibrary,
	detail,
	mesh = false,
	eyes = false,
	crowd = false,
	singleFace = false,
	lumiFill = false,
	warp = false,
	width,
	height,
	signal,
	decode,
	packetSize,
}: Capture &
	Partial<Projection> & {
		detail: boolean;
		resolved?: NonNullable<ReturnType<typeof focusPaths>>;
		mesh?: boolean;
		eyes?: boolean;
		crowd?: boolean;
		singleFace?: boolean;
		lumiFill?: boolean;
		warp?: boolean;
		packetSize: number;
		decode: ({ bytes }: { bytes: Buffer }) => T;
	}) {
	if (
		singleFace &&
		(!detail || projection || eyes || lumiFill || warp || mesh !== crowd)
	)
		throw new Error("Invalid single-face detail capture.");
	if (warp && (!lumiFill || projection))
		throw new Error("Invalid warp fill capture.");
	if (lumiFill && (!crowd || !mesh || eyes || resolved))
		throw new Error("Invalid Lumi fill capture.");
	const paths = resolved ?? focusPaths({ detail, mesh, eyes, lumiFill });
	if (!paths) {
		if (mesh) throw new Error("Install effect-mesh in Model Manager.");
		throw new Error(
			detail
				? "Install effect-detail in Model Manager."
				: "Install the beauty runtime and effect-focus in Model Manager."
		);
	}
	const { python, script, root } = paths;
	const args = [
		"-B",
		"-s",
		script,
		String(width),
		String(height),
		root,
		"--managed-frames",
		...paths.flags,
		...(singleFace
			? [mesh ? "--single-surface" : "--single-landmarks"]
			: warp
				? ["--lumi-warp-fill"]
				: crowd
					? [lumiFill ? "--lumi-face-fill" : "--face-surfaces"]
					: []),
		...(projection ? ["--face-camera"] : []),
		...(projection && projection !== "base"
			? ["--scene-camera", projection]
			: []),
		...(projection && cameraLibrary ? ["--camera-library", cameraLibrary] : []),
	];
	const files = [
		python,
		script,
		...paths.files,
		...(projection && cameraLibrary ? [cameraLibrary] : []),
		...alignmentFiles.map(([name]) => join(root, name)),
	];
	const key = JSON.stringify([
		args,
		files.map((file) => visionFileIdentity({ file })),
	]);
	const sample = landmarkSampler({
		width,
		height,
		lumi: true,
		multiFace: true,
	});
	const worker = acquireLandmarks({
		python,
		args,
		key,
		signal,
		packetSize,
		compact: !!sample,
	});
	return {
		close: worker.close,
		async read({ input }: { input: Uint8Array }) {
			try {
				return decode({
					bytes: await worker.read({
						input: sample ? sample({ input }) : input,
					}),
				});
			} catch (error) {
				worker.abort();
				throw error;
			}
		},
	};
}
