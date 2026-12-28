import { managedTrackerRoot } from "./tracker-paths.js";
import { dirname, join } from "node:path";
import { lstatSync } from "node:fs";
import { CAMERA_BYTES, decodeLandmarks } from "./effect-landmarks.js";
import { fittingPaths, fitSurface } from "./fitting-stream.js";
import { startCapture } from "./focus-stream.js";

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

export function startFitCamera({
	width,
	height,
	signal,
	cameraLibrary,
}: {
	width: number;
	height: number;
	signal: AbortSignal;
	cameraLibrary?: string;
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
		packetSize,
		decode: decodeFitCamera,
	});
}
