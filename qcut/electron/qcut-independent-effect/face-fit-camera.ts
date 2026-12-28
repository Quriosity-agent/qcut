import { managedTrackerRoot } from "./tracker-paths.js";
import { dirname, join } from "node:path";
import { lstatSync } from "node:fs";
import { CAMERA_BYTES, decodeLandmarks } from "./effect-landmarks.js";
import { fittingPaths, fitSurface } from "./fitting-stream.js";
import { decodeMesh, startCapture } from "./focus-stream.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { meshLayout, vertexCount } from "./tint-surface.js";

const packetSize = CAMERA_BYTES + fitSurface.width * fitSurface.height * 4;

export function fitCameraPaths() {
	const paths = fittingPaths();
	if (!paths) return;
	const base = dirname(paths.script);
	const script = join(base, "effect_fitting_camera.py");
	const camera = join(base, "effect_face_camera.py");
	const epnp = join(base, "effect_face_epnp.py");
	const calibration = managedTrackerRoot({ feature: "effect-face" });
	if (!calibration) return;
	const pose = join(calibration, "effect-face-camera-v1.npz");
	if (
		![script, camera, epnp, pose].every((file) =>
			lstatSync(file, { throwIfNoEntry: false })?.isFile()
		)
	)
		return;
	return {
		...paths,
		script,
		files: [...paths.files, paths.script, camera, epnp, pose],
	};
}

export function decodeFitCamera({ bytes }: { bytes: Buffer }) {
	if (bytes.length !== packetSize)
		throw new Error("Unexpected fitted camera packet.");
	const sample = decodeLandmarks({ bytes: bytes.subarray(0, CAMERA_BYTES) });
	const positions = bytes.subarray(CAMERA_BYTES);
	if (!positions.some((byte) => byte !== 0)) return sample;
	if (!sample) throw new Error("Orphaned fitted surface.");
	for (let i = 0; i < positions.length; i += 4) {
		const x = positions.readFloatLE(i);
		if (!(Math.abs(x) <= 65536) || (i % 16 === 12 && x <= 0))
			throw new Error("Invalid fitted projection.");
	}
	return { ...sample, fitted: { positions, mouth: Buffer.alloc(0) } };
}

const slots = 3;
const maskStart = slots * packetSize;
const crowdBytes = maskStart + meshLayout({ crowd: true }).packetBytes;

export function decodeFitCrowd({
	bytes,
}: {
	bytes: Buffer;
}): FacePropSample | null {
	if (bytes.length !== crowdBytes)
		throw new Error("Unexpected fitted crowd packet.");
	const mesh = decodeMesh({ bytes: bytes.subarray(maskStart), crowd: true });
	const count = mesh ? mesh.points.length / vertexCount : 0;
	const subjects: FacePropSample[] = [];
	for (let i = 0; i < slots; i++) {
		const camera = bytes.subarray(i * CAMERA_BYTES, (i + 1) * CAMERA_BYTES);
		const size = packetSize - CAMERA_BYTES;
		const start = slots * CAMERA_BYTES + i * size;
		const fitted = bytes.subarray(start, start + size);
		const sample = decodeFitCamera({ bytes: Buffer.concat([camera, fitted]) });
		if (!!sample !== i < count) throw new Error("Inconsistent fitted masks.");
		if (sample) subjects.push(sample);
	}
	if (!subjects.length) return null;
	return {
		...subjects[0],
		peers: subjects.slice(1),
		maskSurface: bytes.subarray(maskStart + 4),
	};
}

export function startFitCamera({
	width,
	height,
	signal,
	cameraLibrary,
	crowd = false,
}: {
	width: number;
	height: number;
	signal: AbortSignal;
	cameraLibrary?: string;
	crowd?: boolean;
}) {
	const resolved = fitCameraPaths();
	if (!resolved)
		throw new Error(
			"Install effect-fitting and the face camera in Model Manager."
		);
	return startCapture({
		resolved,
		width,
		height,
		signal,
		cameraLibrary,
		projection: "base",
		detail: true,
		mesh: true,
		crowd,
		packetSize: crowd ? crowdBytes : packetSize,
		decode: crowd ? decodeFitCrowd : decodeFitCamera,
	});
}
