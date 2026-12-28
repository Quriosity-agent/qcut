import { styleCapture } from "./makeup-style-stream.js";
import {
	CAMERA_BYTES,
	LANDMARK_BYTES,
	decodeLandmarks,
} from "./effect-landmarks.js";
import { dirname, join } from "node:path";
import { lstatSync } from "node:fs";
import { decodeFitting, fittingBytes, fittingPaths } from "./fitting-stream.js";
import { decodeMesh, startCapture } from "./focus-stream.js";
import { decodePupils, pupilFiles, pupilSurface } from "./face-pupil.js";
import { meshLayout, eyeVertices, vertexCount } from "./tint-surface.js";
import type { FacePropSample } from "./face-prop-transform.js";

const eyeEnd = fittingBytes + meshLayout({ eyes: true }).packetBytes;
const pupilEnd = eyeEnd + pupilSurface.width * 4;
export const expressionBytes = pupilEnd + 12 * 4;

interface CaptureOptions {
	legacy?: boolean;
	projection?: "base" | "sprite" | "vertical";
}
export function expressionPaths({
	legacy = false,
	projection,
}: CaptureOptions = {}) {
	const paths = fittingPaths({ expression: !legacy });
	if (!paths) return;
	const iris = pupilFiles(paths);
	const script = join(dirname(paths.script), "effect_expression.py");
	if (!iris || !lstatSync(script, { throwIfNoEntry: false })?.isFile()) return;
	const camera = projection
		? ["effect_face_camera.py", "effect_face_epnp.py"].map((name) =>
				join(dirname(script), name)
			)
		: [];
	if (
		!camera.every((file) =>
			lstatSync(file, { throwIfNoEntry: false })?.isFile()
		)
	)
		return;
	return {
		...paths,
		script,
		files: [...paths.files, paths.script, ...iris, ...camera],
	};
}

export function decodeExpression({
	bytes,
}: {
	bytes: Buffer;
}): FacePropSample | null {
	if (bytes.length !== expressionBytes)
		throw new Error("Unexpected expression packet size.");
	const fit = decodeFitting({ bytes: bytes.subarray(0, fittingBytes) });
	if (!fit) {
		if (bytes.subarray(fittingBytes).some((b) => b !== 0))
			throw new Error("Orphaned expression geometry.");
		return null;
	}
	const count = fit.points.length / vertexCount;
	const eyes = decodeMesh({
		bytes: bytes.subarray(fittingBytes, eyeEnd),
		eyes: true,
	});
	if (eyes?.points.length !== count * eyeVertices)
		throw new Error("Inconsistent expression eye count.");
	const pupils = decodePupils({
		bytes: bytes.subarray(eyeEnd, pupilEnd),
		count,
	});
	const basis = Array.from({ length: 12 }, (_, i) =>
		bytes.readFloatLE(pupilEnd + 4 * i)
	);
	if (!basis.every((v) => Math.abs(v) <= 65536) || !basis.some((v) => v !== 0))
		throw new RangeError("Invalid expression projection.");
	return {
		...fit,
		fitted: { ...fit.fitted, basis },
		maskSurface: bytes.subarray(4, meshLayout({ crowd: true }).packetBytes),
		eyeSurface: bytes.subarray(fittingBytes + 4, eyeEnd),
		pupilSurface: pupils,
	};
}

export function decodeExpressionCamera({
	bytes,
	paired = false,
}: {
	bytes: Buffer;
	paired?: boolean;
}): FacePropSample | null {
	if (bytes.length !== expressionBytes + CAMERA_BYTES * (paired ? 2 : 1))
		throw new Error("Unexpected expression camera size.");
	const sample = decodeExpression({
		bytes: bytes.subarray(0, expressionBytes),
	});
	const primary = bytes.subarray(
		expressionBytes,
		expressionBytes + CAMERA_BYTES
	);
	const pose = decodeLandmarks({ bytes: primary });
	let overlayCamera: readonly number[] | undefined;
	if (paired) {
		const secondary = bytes.subarray(expressionBytes + CAMERA_BYTES);
		if (
			!primary
				.subarray(0, LANDMARK_BYTES)
				.equals(secondary.subarray(0, LANDMARK_BYTES))
		)
			throw new Error("Inconsistent overlay subject.");
		overlayCamera = decodeLandmarks({ bytes: secondary })?.camera;
	}
	if (!sample && !pose) return null;
	if (!sample || !pose) throw new Error("Inconsistent expression camera.");
	const { points, ...camera } = pose;
	return {
		...sample,
		...camera,
		...(paired ? { overlayCamera } : {}),
		landmarks: points,
	};
}
export function startExpression({
	width,
	height,
	signal,
	legacy = false,
	projection,
	cameraLibrary,
	overlayProjection,
	styles = false,
}: CaptureOptions & {
	styles?: boolean;
	overlayProjection?: "base" | "sprite";
	width: number;
	height: number;
	signal: AbortSignal;
	cameraLibrary?: string;
}) {
	const resolved = expressionPaths({ legacy, projection });
	if (!resolved)
		throw new Error(
			"Install the matching face fitting pack and iris runtime in Model Manager."
		);
	const paired = overlayProjection !== undefined;
	if (paired && (!projection || projection === overlayProjection))
		throw new Error("Overlay requires a separate primary camera.");
	return startCapture({
		...styleCapture({
			enabled: styles,
			resolved: paired
				? {
						...resolved,
						flags: [...resolved.flags, "--overlay-camera", overlayProjection],
					}
				: resolved,
			packetSize: projection
				? expressionBytes + CAMERA_BYTES * (paired ? 2 : 1)
				: expressionBytes,
			decode: projection
				? ({ bytes }) => decodeExpressionCamera({ bytes, paired })
				: decodeExpression,
		}),
		width,
		height,
		signal,
		detail: true,
		mesh: true,
		projection,
		cameraLibrary,
	});
}
