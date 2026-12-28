import { lstatSync } from "node:fs";
import { dirname, join } from "node:path";
import { decodeHead, headPacketBytes } from "./effect-head.js";
import { focusPaths, startCapture } from "./focus-stream.js";
import {
	managedTrackerRoot,
	trackerFiles,
	trackerScript,
} from "./tracker-paths.js";

export function orbitPaths() {
	const paths = focusPaths({ detail: true });
	const script = trackerScript({ name: "effect_orbit_worker" });
	if (!paths || !script) return;
	try {
		const feature = "effect-head";
		const root = managedTrackerRoot({ feature });
		const helpers = [
			"effect_head.py",
			"effect_head_worker.py",
			"effect_face_camera.py",
			"effect_face_epnp.py",
		].map((name) => join(dirname(script), name));
		if (!root || !helpers.every((file) => lstatSync(file).isFile())) return;
		return {
			...paths,
			script,
			files: [
				...paths.files,
				paths.script,
				...helpers,
				...trackerFiles({ feature }).map(({ name }) => join(root, name)),
			],
			flags: [...paths.flags, "--head-models", root],
		};
	} catch {
		return;
	}
}

export function startHeadOrbit({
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
	const resolved = orbitPaths();
	if (!resolved)
		throw new Error("Install effect-head and effect-detail in Model Manager.");
	return startCapture({
		resolved,
		width,
		height,
		signal,
		projection: "vertical",
		cameraLibrary,
		detail: true,
		packetSize: headPacketBytes,
		decode: decodeHead,
	});
}
