import { existsSync, lstatSync } from "node:fs";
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

export function focusPaths({ detail = false }: { detail?: boolean } = {}) {
	const paths = alignmentPaths({ includeDetector: false });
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
		return {
			...paths,
			files,
			flags: ["--detail-models", modelRoot, "--effect-models", faceRoot],
		};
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
	detail = false,
	width,
	height,
	signal,
}: {
	width: number;
	height: number;
	signal: AbortSignal;
	detail?: boolean;
}) {
	const paths = focusPaths({ detail });
	if (!paths)
		throw new Error(
			detail
				? "Install effect-detail in Model Manager."
				: "Install the beauty runtime and effect-focus in Model Manager."
		);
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
	];
	const files = [
		python,
		script,
		...paths.files,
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
		multiFace: detail,
	});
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
