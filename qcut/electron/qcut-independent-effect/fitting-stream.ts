import { dirname, join } from "node:path";
import { lstatSync } from "node:fs";
import { managedTrackerRoot, trackerFiles } from "./tracker-paths.js";
import { decodeMesh, focusPaths, startCapture } from "./focus-stream.js";
import {
	meshLayout,
	faceSlots,
	vertexCount,
	crowdSurface,
} from "./tint-surface.js";

const meshBytes = meshLayout({ crowd: true }).packetBytes;
export const mouthSurface = {
	...crowdSurface,
	width: crowdSurface.width + faceSlots,
};
const mouthEnd = meshBytes + faceSlots * 4;
export const fitVertices = 1463;
export const fitSurface = { width: 4, height: fitVertices, stream: true };
export const fittingBytes = mouthEnd + fitSurface.width * fitSurface.height * 4;

export function fittingPaths({
	expression = false,
}: {
	expression?: boolean;
} = {}) {
	const paths = focusPaths({ mesh: true });
	if (!paths) return;
	try {
		const feature = expression ? "effect-expression" : "effect-fitting";
		const root = managedTrackerRoot({ feature });
		if (!root) return;
		const scripts = [
			"effect_fitting",
			"mouth_state",
			"facefitting1256_geometry",
			"facefitting1256_solver",
			"facefitting_pose",
			"facefitting_solver",
			"facefitting_geometry",
			"facefitting_input",
		].map((name) => join(dirname(paths.script), name + ".py"));
		if (!scripts.every((file) => lstatSync(file).isFile())) return;
		return {
			...paths,
			script: scripts[0],
			files: [
				...paths.files,
				paths.script,
				...scripts.slice(1),
				...trackerFiles({ feature }).map(({ name }) => join(root, name)),
			],
			flags: [
				...paths.flags,
				expression ? "--expression-models" : "--fitting-models",
				root,
			],
		};
	} catch {
		return;
	}
}

export function decodeFitting({ bytes }: { bytes: Buffer }) {
	if (bytes.length !== fittingBytes)
		throw new Error("Unexpected fitted face packet size.");
	const mesh = decodeMesh({ bytes: bytes.subarray(0, meshBytes), crowd: true });
	if (!mesh) {
		if (bytes.subarray(meshBytes).some((v) => v !== 0))
			throw new Error("Inactive fitted face has data.");
		return null;
	}
	for (let i = 0; i < faceSlots; i++) {
		const value = bytes.readFloatLE(meshBytes + 4 * i);
		if (value !== 0 && (value !== 1 || i >= mesh.points.length / vertexCount))
			throw new Error("Invalid mouth state.");
	}
	const positions = bytes.subarray(mouthEnd);
	for (let i = 0; i < positions.length; i += 4) {
		const x = positions.readFloatLE(i);
		if (!(Math.abs(x) <= 65536) || (i % 16 === 12 && x <= 0))
			throw new Error("Invalid fitted face coordinate.");
	}
	return { ...mesh, fitted: { positions, mouth: bytes.subarray(4, mouthEnd) } };
}

export function startFittedFace({
	width,
	height,
	signal,
}: {
	width: number;
	height: number;
	signal: AbortSignal;
}) {
	const resolved = fittingPaths();
	if (!resolved) throw new Error("Install effect-fitting in Model Manager.");
	return startCapture({
		resolved,
		width,
		height,
		signal,
		detail: true,
		mesh: true,
		packetSize: fittingBytes,
		decode: decodeFitting,
	});
}
