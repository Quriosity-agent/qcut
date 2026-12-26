import { lstatSync } from "node:fs";
import { dirname, join } from "node:path";
import { alignmentPaths } from "./effect-landmarks.js";
import { startCapture } from "./focus-stream.js";
import { managedTrackerRoot, trackerFiles } from "./tracker-paths.js";

export interface AvatarFrame {
	camera: number[];
	expressions: Float32Array;
	acquired: boolean;
	points: [];
}

const packetSize = (1 + 12 + 52) * Float32Array.BYTES_PER_ELEMENT;

export function decodeAvatar({ bytes }: { bytes: Buffer }): AvatarFrame | null {
	if (bytes.length !== packetSize)
		throw new Error("Unexpected avatar packet size.");
	const state = bytes.readFloatLE(0);
	if (state === 0 && bytes.every((value) => value === 0)) return null;
	const values = Array.from({ length: 64 }, (_, i) =>
		bytes.readFloatLE((i + 1) * 4)
	);
	const camera = values.slice(0, 12);
	const weights = values.slice(12);
	if (
		(state !== 1 && state !== 2) ||
		!values.every(Number.isFinite) ||
		camera[11] >= 0 ||
		weights.some((value) => Math.abs(value) > 8)
	) {
		throw new Error("Invalid avatar pose or expression.");
	}
	return {
		camera,
		expressions: Float32Array.from(weights),
		acquired: state === 1,
		points: [],
	};
}

export function avatarPaths({ compact = false }: { compact?: boolean } = {}) {
	try {
		const paths = alignmentPaths({ includeDetector: false });
		const face = managedTrackerRoot({ feature: "effect-face" });
		const driver = managedTrackerRoot({ feature: "effect-avatar" });
		if (!paths || !face || !driver) return;
		const files = ["effect_avatar.py", "effect_face_camera.py"].map((name) =>
			join(dirname(paths.script), name)
		);
		if (!files.every((file) => lstatSync(file).isFile())) return;
		for (const [feature, root] of [
			["effect-avatar", driver],
			["effect-face", face],
		] as const) {
			for (const { name } of trackerFiles({ feature }))
				files.push(join(root, name));
		}
		const flags = ["--avatar-models", driver, "--effect-models", face];
		if (compact) flags.push("--avatar-compact");
		return { ...paths, files, flags };
	} catch {
		return;
	}
}

export function startAvatar({
	width,
	height,
	compact,
	cameraLibrary,
	signal,
}: {
	width: number;
	height: number;
	compact?: boolean;
	cameraLibrary?: string;
	signal: AbortSignal;
}) {
	const resolved = avatarPaths({ compact });
	if (!resolved)
		throw new Error("Install 3D Avatars for Effects in Model Manager.");
	return startCapture({
		width,
		height,
		signal,
		detail: false,
		projection: "base",
		cameraLibrary,
		resolved,
		packetSize,
		decode: decodeAvatar,
	});
}
