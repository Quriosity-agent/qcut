import { dirname, join } from "node:path";
import { lstatSync } from "node:fs";
import { managedTrackerRoot, trackerFiles } from "./tracker-paths.js";
import { meshLayout } from "./tint-surface.js";
import { decodeMesh, focusPaths, startCapture } from "./focus-stream.js";

export const denseSurface = { width: 8, height: 1834, stream: true };
export const denseBytes = denseSurface.width * denseSurface.height * 4;

const eyeBytes = meshLayout({ eyes: true }).packetBytes;

export function densePaths({ eyes }: { eyes: boolean }) {
	const paths = focusPaths({ detail: true, mesh: eyes, eyes });
	if (!paths) return;
	try {
		const feature = "effect-dense-fitting";
		const root = managedTrackerRoot({ feature });
		if (!root) return;
		const scripts = [
			"effect_dense_fitting",
			"facefitting_input",
			"facefitting_model",
			"facefitting_output",
			"facefitting_geometry",
			"facefitting_pose",
			"facefitting_solver",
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
			flags: [...paths.flags, "--dense-models", root],
		};
	} catch {
		return;
	}
}

export function decodeDense({ bytes, eyes }: { bytes: Buffer; eyes: boolean }) {
	if (eyes) {
		const mesh = decodeMesh({ bytes: bytes.subarray(denseBytes), eyes: true });
		const fit = decodeDenseSurface({ bytes: bytes.subarray(0, denseBytes) });
		if (!mesh && !fit) return null;
		if (!mesh || !fit) throw new Error("Inconsistent dense eye surface.");
		return { ...mesh, dense: fit.dense };
	}
	return decodeDenseSurface({ bytes });
}

function decodeDenseSurface({ bytes }: { bytes: Buffer }) {
	if (bytes.length !== denseBytes)
		throw new Error("Unexpected dense face packet size.");
	if (bytes.readFloatLE(12) === 0 && !bytes.some((byte) => byte !== 0))
		return null;
	for (let i = 0; i < bytes.length; i += 4) {
		const value = bytes.readFloatLE(i);
		const offset = i % 32;
		if (
			!(Math.abs(value) <= (offset < 16 ? 65536 : 1.00001)) ||
			(offset === 12 && value <= 0) ||
			(offset === 28 && value < 0)
		)
			throw new RangeError("Invalid dense face coordinate.");
	}
	return { points: [], dense: bytes };
}

export function startDenseFace({
	width,
	height,
	signal,
	eyes,
}: {
	eyes: boolean;
	width: number;
	height: number;
	signal: AbortSignal;
}) {
	const resolved = densePaths({ eyes });
	if (!resolved)
		throw new Error("Install effect-dense-fitting in Model Manager.");
	return startCapture({
		resolved,
		width,
		height,
		signal,
		detail: true,
		packetSize: denseBytes + (eyes ? eyeBytes : 0),
		decode: ({ bytes }) => decodeDense({ bytes, eyes }),
	});
}
