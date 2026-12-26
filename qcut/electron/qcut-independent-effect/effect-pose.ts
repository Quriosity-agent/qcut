import { accessSync, constants } from "node:fs";
import { join } from "node:path";
import { filterExecutionPaths } from "../qcut-independent-filter/skin-provider.js";
import { createTrackerPool } from "./landmark-pool.js";
import {
	landmarkSampler,
	landmarkSize,
	validVisionSize,
} from "./landmark-frame.js";
import {
	managedTrackerRoot,
	trackerFiles,
	trackerScript,
	visionFileIdentity,
} from "./tracker-paths.js";

export interface PosePoint {
	x: number;
	y: number;
	score: number;
	valid: boolean;
}
export interface BodyPose {
	secondary?: BodyPose;
	rect: { x: number; y: number; width: number; height: number };
	points: readonly PosePoint[];
}

const packetSize = 19 * 4 * 4;
const feature = "effect-body";
let pool: ReturnType<typeof createTrackerPool> | undefined;

export function decodePose({ packet }: { packet: Buffer }): BodyPose | null {
	if (packet.length !== packetSize)
		throw new Error("Invalid skeleton packet length.");
	const values = Array.from({ length: packetSize / 4 }, (_, i) =>
		packet.readFloatLE(i * 4)
	);
	if (values.every((v) => v === 0)) return null;
	if (!values.every(Number.isFinite))
		throw new Error("Non-finite skeleton data.");
	const [x, y, width, height] = values;
	if (
		x < 0 ||
		y < 0 ||
		width <= 0 ||
		height <= 0 ||
		x + width > 1.000001 ||
		y + height > 1.000001
	)
		throw new Error("Invalid skeleton bounds.");
	const points: PosePoint[] = [];
	for (let i = 4; i < values.length; i += 4) {
		const px = values[i],
			py = values[i + 1],
			score = values[i + 2],
			flag = values[i + 3];
		if (
			(flag !== 0 && flag !== 1) ||
			Math.abs(px) > 3 ||
			Math.abs(py) > 3 ||
			score < -1 ||
			score > 2
		)
			throw new Error("Invalid skeleton landmark.");
		points.push({ x: px, y: py, score, valid: flag === 1 });
	}
	return { rect: { x, y, width, height }, points };
}

export function decodePairedPose({
	packet,
}: {
	packet: Buffer;
}): BodyPose | null {
	if (packet.length !== 2 * packetSize)
		throw new Error("Invalid paired skeleton packet length.");
	const first = decodePose({ packet: packet.subarray(0, packetSize) });
	const second = decodePose({ packet: packet.subarray(packetSize) });
	if (!second) return first;
	if (!first) throw new Error("Missing primary skeleton.");
	return { ...first, secondary: second };
}
export function posePaths() {
	try {
		const root = managedTrackerRoot({ feature });
		const script = trackerScript({ name: "effect_body_worker" });
		if (!root || !script) return;
		const { python } = filterExecutionPaths({ environment: process.env });
		accessSync(python, constants.X_OK);
		const files = [
			python,
			script,
			...trackerFiles({ feature }).map(({ name }) => join(root, name)),
		];
		const key = JSON.stringify(
			files.map((file) => visionFileIdentity({ file }))
		);
		return { python, script, root, key };
	} catch {
		return;
	}
}

export function preparePose() {
	const paths = posePaths();
	if (!paths) return;
	pool ??= createTrackerPool();
	const { python, script, root, key } = paths;
	pool.primeLandmarks({
		python,
		args: ["-B", script, root, "--await-layout"],
		key,
	});
}

export function startPose({
	width,
	height,
	signal,
	sharedInput,
	compact = false,
	paired = false,
}: {
	width: number;
	height: number;
	signal: AbortSignal;
	sharedInput: boolean;
	compact?: boolean;
	paired?: boolean;
}) {
	signal.throwIfAborted();
	if (!validVisionSize({ width, height }))
		throw new Error("Invalid skeleton frame dimensions.");
	const paths = posePaths();
	if (!paths)
		throw new Error("Install Body Tracking for Effects in Local Models.");
	const { python, script, root, key } = paths;
	const detector = { width, height, lumi: !compact, multiFace: !compact };
	const size = landmarkSize(detector);
	const workerSize = compact ? size : { width, height };
	const layout = Buffer.alloc(4);
	layout.writeUInt16LE(workerSize.width);
	layout.writeUInt16LE(workerSize.height, 2);
	const source = sharedInput ? size : { width, height };
	const sample = sharedInput ? undefined : landmarkSampler(detector);
	if (
		!sharedInput &&
		!sample &&
		(workerSize.width !== width || workerSize.height !== height)
	)
		throw new Error("Unsupported compact skeleton aspect ratio.");
	pool ??= createTrackerPool();
	const worker = pool.acquireLandmarks({
		python,
		args: [
			"-B",
			script,
			root,
			String(workerSize.width),
			String(workerSize.height),
			...(paired ? ["--pair"] : []),
		],
		signal,
		compact: sharedInput || !!sample,
		packetSize: paired ? packetSize * 2 : packetSize,
		key: JSON.stringify([key, workerSize.width, workerSize.height, paired]),
		capture: paired ? undefined : { key, layout },
	});
	return {
		close: worker.close,
		async read({ input }: { input: Uint8Array }) {
			try {
				if (input.byteLength !== source.width * source.height * 4)
					throw new Error("Invalid skeleton frame length.");
				const packet = await worker.read({
					input: sample ? sample({ input }) : input,
				});
				return paired ? decodePairedPose({ packet }) : decodePose({ packet });
			} catch (error) {
				worker.abort();
				throw error;
			}
		},
	};
}
