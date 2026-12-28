import { accessSync, constants } from "node:fs";
import { join } from "node:path";
import { filterExecutionPaths } from "../qcut-independent-filter/skin-provider.js";
import {
	landmarkSampler,
	landmarkSize,
	validVisionSize,
} from "./landmark-frame.js";
import { createTrackerPool } from "./landmark-pool.js";
import { maskStream } from "./portrait-mask-stream.js";
import {
	managedTrackerRoot,
	trackerFiles,
	trackerScript,
	visionFileIdentity,
} from "./tracker-paths.js";

const pool = createTrackerPool();
const feature = "effect-depth";

export function depthPaths() {
	try {
		const root = managedTrackerRoot({ feature });
		const script = trackerScript({ name: "effect_depth_worker" });
		if (!root || !script) return;
		const { python } = filterExecutionPaths({ environment: process.env });
		accessSync(python, constants.X_OK);
		const [entry] = trackerFiles({ feature });
		return { python, script, model: join(root, entry.name) };
	} catch {
		return;
	}
}

interface Canvas {
	width: number;
	height: number;
}

export function depthLayout({ width, height }: Canvas) {
	if (!validVisionSize({ width, height }))
		throw new RangeError("Invalid scene depth dimensions.");
	const size = landmarkSize({ width, height, lumi: false });
	const longest = Math.max(size.width, size.height);
	const edge = (side: number) =>
		Math.max(1, Math.round((5 * side) / longest)) * 32;
	return { width: edge(size.width), height: edge(size.height) };
}

export function openDepth({
	width,
	height,
	signal,
	normalize = false,
}: Canvas & { signal: AbortSignal; normalize?: boolean }) {
	const paths = depthPaths();
	if (!paths) throw new Error("Install Scene Depth in Model Manager.");
	const { python, model, script } = paths;
	const size = depthLayout({ width, height });
	const orientation = "top-left";
	const plane = maskStream({ ...size, orientation });
	const args = [script, model, String(width), String(height)];
	if (normalize) args.push("--normalize");
	const sample = landmarkSampler({ width, height, lumi: false });
	const identity = [python, model, script].map((file) =>
		visionFileIdentity({ file })
	);
	const worker = pool.acquireLandmarks({
		python,
		args,
		key: JSON.stringify([args, identity]),
		signal,
		compact: !!sample,
		packetSize: size.width * size.height,
	});
	return {
		close: worker.close,
		texture: plane.texture,
		async prepare({ input }: { input: Uint8Array }) {
			try {
				if (input.byteLength !== width * height * 4)
					throw new Error("Invalid depth frame length.");
				const bytes = await worker.read({
					input: sample ? sample({ input }) : input,
				});
				plane.update({ mask: { ...size, orientation, bytes } });
				return plane.data;
			} catch (error) {
				worker.abort();
				throw error;
			}
		},
	};
}
