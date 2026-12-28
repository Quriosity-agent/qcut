import { accessSync, constants } from "node:fs";
import { join } from "node:path";
import type { SkinMaskFrame } from "../qcut-independent-filter/skin-mask-source.js";
import { filterExecutionPaths } from "../qcut-independent-filter/skin-provider.js";
import { createTrackerPool } from "./landmark-pool.js";
import {
	managedTrackerRoot,
	trackerScript,
	visionFileIdentity,
} from "./tracker-paths.js";
import type { DoodleTime } from "./doodle-clock.js";

const pool = createTrackerPool();
const header = 8 + 32 * 9;
export const doodlePoints = 4096;

export function doodlePaths() {
	try {
		const root = managedTrackerRoot({ feature: "effect-portrait" });
		const script = trackerScript({ name: "effect_doodle_worker" });
		if (!root || !script) return;
		const table = join(root, "effect-doodle-layout-v1.json");
		accessSync(table, constants.R_OK);
		const { python } = filterExecutionPaths({ environment: process.env });
		accessSync(python, constants.X_OK);
		return { root, script, table, python };
	} catch {
		return;
	}
}

export function unpackDoodle({ packet }: { packet: Buffer }) {
	if (packet.length !== 4 * (header + doodlePoints))
		throw new Error("Invalid doodle packet size.");
	const values = Array.from({ length: header }, (_, i) =>
		packet.readFloatLE(4 * i)
	);
	const [count, first, second, brightness, top, bottom] = values;
	if (
		!values.every(Number.isFinite) ||
		![count, first, second].every((v) => Number.isInteger(v) && v >= 0) ||
		count > 32 ||
		first + second > doodlePoints
	)
		throw new Error("Invalid doodle geometry.");
	const items = Array.from({ length: count }, (_, i) => {
		const start = 8 + i * 9;
		const id = values[start];
		if (!Number.isInteger(id) || id < 0 || id >= 120)
			throw new Error("Invalid doodle index.");
		return { id, corners: values.slice(start + 1, start + 9) };
	});
	return {
		items,
		first,
		second,
		brightness,
		top,
		bottom,
		points: packet.subarray(header * 4),
	};
}
export type DoodleShapes = ReturnType<typeof unpackDoodle>;

export function openDoodleStream({
	width,
	height,
	maskWidth,
	maskHeight,
	signal,
}: {
	width: number;
	height: number;
	maskWidth: number;
	maskHeight: number;
	signal: AbortSignal;
}) {
	const paths = doodlePaths();
	if (!paths)
		throw new Error("Install the portrait effect models for doodle placement.");
	const { python, script, root, table } = paths;
	const args = ["-B", script, root, String(maskWidth), String(maskHeight)];
	const key = JSON.stringify([
		args,
		...[python, script, table].map((file) => visionFileIdentity({ file })),
	]);
	const data = Buffer.alloc(maskWidth * maskHeight * 4);
	const worker = pool.acquireLandmarks({
		python,
		args,
		key,
		signal,
		compact: false,
		packetSize: 4 * (header + doodlePoints),
	});
	return {
		close: worker.close,
		async read({
			input,
			mask,
			stamp,
		}: {
			input: Uint8Array;
			mask: SkinMaskFrame;
			stamp: DoodleTime;
		}) {
			try {
				if (
					mask.orientation !== "top-left" ||
					mask.width !== maskWidth ||
					mask.height !== maskHeight ||
					mask.bytes.length * 4 !== data.length ||
					input.length !== width * height * 4
				)
					throw new RangeError("Unexpected doodle matte layout.");
				for (let y = 0; y < maskHeight; y++) {
					const row = Math.floor(((y + 0.5) * height) / maskHeight) * width;
					for (let x = 0; x < maskWidth; x++) {
						const k = row + Math.floor(((x + 0.5) * width) / maskWidth);
						const j = y * maskWidth + x;
						data[4 * j] = mask.bytes[j];
						data[4 * j + 1] = Math.max(
							input[k * 4],
							input[k * 4 + 1],
							input[k * 4 + 2]
						);
					}
				}
				data[2] = stamp.seed & 255;
				data[6] = stamp.seed >> 8;
				data[10] = stamp.distance;
				data[14] = Number(stamp.refresh);
				return unpackDoodle({ packet: await worker.read({ input: data }) });
			} catch (error) {
				worker.abort();
				throw error;
			}
		},
	};
}
