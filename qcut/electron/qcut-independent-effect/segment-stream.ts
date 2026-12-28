import { accessSync, constants, lstatSync } from "node:fs";
import { join } from "node:path";
import { managedFeaturePath } from "../model-manager/paths.js";
import { filterExecutionPaths } from "../qcut-independent-filter/skin-provider.js";
import { landmarkSize, validVisionSize } from "./landmark-frame.js";
import { createTrackerPool } from "./landmark-pool.js";
import {
	trackerFiles,
	trackerScript,
	visionFileIdentity,
} from "./tracker-paths.js";

const pool = createTrackerPool();
const feature = "effect-portrait";
const artifacts = {
	"light-normal": "effect-normal-v1.onnx",
	"light-depth": "effect-light-depth-v1.onnx",
	"scene-normal": "effect-scene-normal-v1.onnx",
	parsing: "effect-human-parsing-v1.npz",
	hair: "effect-hair-skin-v1.npz",
	"hair-compact": "effect-hair-skin-v1.npz",
} as const;
interface SegmentLayout {
	mode: keyof typeof artifacts;
	width: number;
	height: number;
}

function silhouettePaths() {
	const root = managedFeaturePath({ feature: "filter-scenes" });
	if (!lstatSync(root).isDirectory())
		throw new Error("Missing silhouette directory.");
	const files = trackerFiles({ feature: "filter-scenes" })
		.filter(
			({ name }) =>
				name === "portrait-v15.onnx" || name === "portrait-v15-fc.f32"
		)
		.map(({ name, bytes }) => {
			const file = join(root, name);
			const info = lstatSync(file);
			if (!info.isFile() || info.size !== bytes)
				throw new Error("Missing silhouette dependency.");
			return file;
		});
	if (files.length !== 2) throw new Error("Incomplete silhouette manifest.");
	return { root, files };
}

export function segmentPaths({ mode }: Pick<SegmentLayout, "mode">) {
	try {
		const script = trackerScript({ name: "effect_segment_worker" });
		const entry = trackerFiles({ feature }).find(
			({ name }) => name === artifacts[mode]
		);
		if (!script || !entry) return;
		const root = managedFeaturePath({ feature });
		if (!lstatSync(root).isDirectory()) return;
		const model = join(root, entry.name);
		const file = lstatSync(model);
		if (!file.isFile() || file.size !== entry.bytes) return;
		const { python } = filterExecutionPaths({ environment: process.env });
		accessSync(python, constants.X_OK);
		return {
			root,
			script,
			model,
			python,
			silhouette: mode === "light-normal" ? silhouettePaths() : undefined,
		};
	} catch {
		return;
	}
}

export function segmentLayout({ mode, width, height }: SegmentLayout) {
	if (!validVisionSize({ width, height }) || !Object.hasOwn(artifacts, mode))
		throw new RangeError("Invalid segment layout.");
	if (mode === "scene-normal") return { width: 128, height: 224, stream: true };
	if (mode === "light-normal" || mode === "light-depth") {
		const canvas = landmarkSize({ width, height, lumi: true, multiFace: true });
		const long = Math.max(canvas.width, canvas.height);
		const length = mode === "light-normal" ? 400 : 384;
		const edge = (side: number) =>
			Math.max(1, Math.round((side * length) / (long * 32))) * 32;
		return {
			width: edge(canvas.width),
			height: edge(canvas.height),
			stream: true,
		};
	}
	const short = Math.min(width, height);
	const long = Math.max(width, height);
	// Parsing halves both dimensions after the input is quantized to 16-pixel tiles.
	const small =
		mode === "parsing" ? Math.max(1, Math.round((14 * short) / long)) * 8 : 128;
	const large =
		mode === "parsing"
			? 112
			: Math.min(256, Math.round((8 * long) / short) * 16);
	return {
		width: width <= height ? small : large,
		height: width <= height ? large : small,
		stream: true,
	};
}

export function openSegmentStream({
	width,
	height,
	mode,
	signal,
	flowLibrary,
}: SegmentLayout & { signal: AbortSignal; flowLibrary?: string }) {
	const texture = segmentLayout({ width, height, mode });
	const paths = segmentPaths({ mode });
	if (!paths)
		throw new Error(
			"Install the portrait parsing and relighting pack in Local Models."
		);
	const { root, script, model, python } = paths;
	const args = ["-B", script, mode, root, String(width), String(height)];
	if (paths.silhouette) args.push(paths.silhouette.root);
	if (flowLibrary) {
		if (mode !== "light-normal" && mode !== "light-depth")
			throw new Error("Unexpected lighting helper.");
		args.push("--lighting-flow", flowLibrary);
	}
	const identity = [
		python,
		model,
		script,
		...(paths.silhouette?.files ?? []),
		...(flowLibrary ? [flowLibrary] : []),
	].map((file) => visionFileIdentity({ file }));
	const worker = pool.acquireLandmarks({
		python,
		args,
		signal,
		key: JSON.stringify([args, identity]),
		compact: false,
		packetSize: texture.width * texture.height * 4,
	});
	return {
		texture,
		close: worker.close,
		async prepare({ input }: { input: Uint8Array }) {
			try {
				if (input.byteLength !== width * height * 4)
					throw new RangeError("Invalid segment frame length.");
				return await worker.read({ input });
			} catch (error) {
				worker.abort();
				throw error;
			}
		},
	};
}
