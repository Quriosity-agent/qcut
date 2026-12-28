import { accessSync, constants } from "node:fs";
import { filterExecutionPaths } from "../qcut-independent-filter/skin-provider.js";
import { createTrackerPool } from "./landmark-pool.js";
import {
	landmarkSize,
	landmarkSampler,
	validVisionSize,
} from "./landmark-frame.js";
import { trackerScript, visionFileIdentity } from "./tracker-paths.js";
const pool = createTrackerPool();

export function motionPaths() {
	try {
		const script = trackerScript({ name: "effect_motion_worker" });
		if (!script) return;
		const { python } = filterExecutionPaths({ environment: process.env });
		accessSync(python, constants.X_OK);
		return { script, python };
	} catch {
		return;
	}
}

export function motionLayout({
	width,
	height,
}: {
	width: number;
	height: number;
}) {
	if (!validVisionSize({ width, height }))
		throw new RangeError("Invalid motion frame dimensions.");
	const source = landmarkSize({ width, height, lumi: true, multiFace: true });
	const texture = {
		width: Math.max(1, source.width >> 1),
		height: Math.max(1, source.height >> 1),
		stream: true,
	};
	return { source, texture };
}

export function openMotionStream({
	width,
	height,
	signal,
}: {
	width: number;
	height: number;
	signal: AbortSignal;
}) {
	const paths = motionPaths();
	if (!paths)
		throw new Error("Motion tracking requires the independent Python runtime.");
	const { script, python } = paths;
	const { source, texture } = motionLayout({ width, height });
	const sample = landmarkSampler({
		width,
		height,
		lumi: true,
		multiFace: true,
		allowLarge: true,
	});
	const args = ["-B", script, String(source.width), String(source.height)];
	const key = JSON.stringify([
		args,
		...[python, script].map((file) => visionFileIdentity({ file })),
	]);
	const start = () =>
		pool.acquireLandmarks({
			python,
			args,
			key,
			signal,
			compact: false,
			packetSize: texture.width * texture.height * 4,
		});
	let worker = start();
	return {
		texture,
		close: () => worker.close(),
		async read({ input, reset }: { input: Uint8Array; reset: boolean }) {
			try {
				if (input.byteLength !== width * height * 4)
					throw new RangeError("Invalid motion frame length.");
				if (reset) {
					await worker.close();
					worker = start();
				}
				return await worker.read({ input: sample ? sample({ input }) : input });
			} catch (error) {
				worker.abort();
				throw error;
			}
		},
	};
}
