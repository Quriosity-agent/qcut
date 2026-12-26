import { existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { alignmentPaths, alignmentFiles } from "./effect-landmarks.js";
import { createTrackerPool } from "./landmark-pool.js";
import { landmarkSampler } from "./landmark-frame.js";
import {
	managedTrackerRoot,
	trackerFiles,
	visionFileIdentity,
} from "./tracker-paths.js";
import type { FollowFace } from "./follow-crop.js";

const { acquireLandmarks } = createTrackerPool();
const SUBJECTS = 5;
const ROW_BYTES = 5 * Float32Array.BYTES_PER_ELEMENT;
const PACKET_SIZE = SUBJECTS * ROW_BYTES;

export function focusPaths() {
	const paths = alignmentPaths({ includeDetector: false });
	if (!paths) return;
	const detector = join(dirname(paths.script), "effect_focus.py");
	if (!existsSync(detector)) return;
	try {
		const focusRoot = managedTrackerRoot({ feature: "effect-focus" });
		if (focusRoot) return { ...paths, focusRoot, detector };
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

export function startFocus({
	width,
	height,
	signal,
}: {
	width: number;
	height: number;
	signal: AbortSignal;
}) {
	const paths = focusPaths();
	if (!paths)
		throw new Error(
			"Install the beauty runtime and effect-focus in Model Manager."
		);
	const { python, script, root, focusRoot, detector } = paths;
	const args = [
		"-B",
		"-s",
		script,
		String(width),
		String(height),
		root,
		"--managed-frames",
		"--focus-models",
		focusRoot,
	];
	const files = [
		python,
		script,
		detector,
		...alignmentFiles.map(([name]) => join(root, name)),
		...trackerFiles({ feature: "effect-focus" }).map(({ name }) =>
			join(focusRoot, name)
		),
	];
	const key = JSON.stringify([
		args,
		files.map((file) => visionFileIdentity({ file })),
	]);
	const sample = landmarkSampler({ width, height, lumi: true });
	const worker = acquireLandmarks({
		python,
		args,
		key,
		signal,
		packetSize: PACKET_SIZE,
		compact: !!sample,
	});
	return {
		close: worker.close,
		async read({ input }: { input: Uint8Array }) {
			try {
				return decodeFocus({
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
