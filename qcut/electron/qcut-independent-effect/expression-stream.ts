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

export function expressionPaths({ legacy = false }: { legacy?: boolean } = {}) {
	const paths = fittingPaths({ expression: !legacy });
	if (!paths) return;
	const iris = pupilFiles(paths);
	const script = join(dirname(paths.script), "effect_expression.py");
	if (!iris || !lstatSync(script, { throwIfNoEntry: false })?.isFile()) return;
	return { ...paths, script, files: [...paths.files, paths.script, ...iris] };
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

export function startExpression({
	width,
	height,
	signal,
	legacy = false,
}: {
	width: number;
	height: number;
	signal: AbortSignal;
	legacy?: boolean;
}) {
	const resolved = expressionPaths({ legacy });
	if (!resolved)
		throw new Error(
			"Install the matching face fitting pack and iris runtime in Model Manager."
		);
	return startCapture({
		resolved,
		width,
		height,
		signal,
		detail: true,
		mesh: true,
		packetSize: expressionBytes,
		decode: decodeExpression,
	});
}
