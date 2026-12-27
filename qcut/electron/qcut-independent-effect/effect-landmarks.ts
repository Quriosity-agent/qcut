import { accessSync, constants, lstatSync } from "node:fs";
import { join } from "node:path";
import {
	trackerFiles,
	managedTrackerRoot,
	trackerScript,
	visionFileIdentity,
} from "./tracker-paths.js";
export { visionFileIdentity } from "./tracker-paths.js";
import { landmarkSampler, validVisionSize } from "./landmark-frame.js";
import { acquireLandmarks, primeLandmarks } from "./landmark-pool.js";
import { filterExecutionPaths } from "../qcut-independent-filter/skin-provider.js";
import {
	panelMeshBytes,
	panelIdentity,
	readPanelContour,
	type PanelScene,
} from "./panel-packet.js";
import type { FacePropSample } from "./face-prop-transform.js";

export type BaseAlignment = boolean | "projected" | "regions";
export const panelSlotCount = 5;
export const LANDMARK_BYTES = 216 * 4;
export const TRACKED_LANDMARK_BYTES = LANDMARK_BYTES * 2 + 8;
export const CAMERA_BYTES = LANDMARK_BYTES + 12 * 4;
export const alignmentFiles = [
	["body-face-video-policy-v1.json", 752],
	["face-align-120.onnx", 2460958],
	["face-align-160.onnx", 2451456],
	["alignment-assets-v1.npz", 2286],
] as const;

const artifacts = [
	...alignmentFiles,
	["face-detector-dynamic.onnx", 1749659] as const,
];
const facePack = trackerFiles({ feature: "effect-face" });
export function alignmentPaths({
	includeDetector,
}: {
	includeDetector: boolean;
}) {
	const script = trackerScript({ name: "effect_face_worker" });
	if (!script) return;
	try {
		const { python, runtimeRoot } = filterExecutionPaths({
			environment: process.env,
		});
		const root = join(runtimeRoot, "research");
		accessSync(python, constants.X_OK);
		for (const [name, size] of includeDetector ? artifacts : alignmentFiles) {
			const file = lstatSync(join(root, name));
			if (!file.isFile() || file.size !== size) return;
		}
		return { python, script, root };
	} catch {
		return;
	}
}

export function landmarkPaths({
	baseAlignment = false,
}: {
	baseAlignment?: BaseAlignment;
} = {}) {
	const paths = alignmentPaths({ includeDetector: true });
	if (!paths) return;
	try {
		const faceRoot = managedTrackerRoot({ feature: "effect-face" });
		if (baseAlignment && !faceRoot) return;
		return {
			...paths,
			...(baseAlignment ? { baseAlignment } : {}),
			...(faceRoot ? { faceRoot } : {}),
		};
	} catch {
		return;
	}
}

export function decodeLandmarks({
	bytes,
}: {
	bytes: Buffer;
}): FacePropSample | null {
	if (bytes.length !== LANDMARK_BYTES && bytes.length !== CAMERA_BYTES)
		throw new Error("Unexpected effect landmark size.");
	if (bytes.readFloatLE(0) === 0 && bytes.every((v) => v === 0)) return null;
	const values = Array.from({ length: bytes.length / 4 }, (_, i) =>
		bytes.readFloatLE(4 * i)
	);
	if (values[0] !== 1 || !values.every(Number.isFinite))
		throw new Error("Invalid effect face pose.");
	const transform = values.slice(216);
	return {
		...(transform.some((value) => value !== 0) ? { camera: transform } : {}),
		points: Array.from({ length: 106 }, (_, i) => ({
			x: values[2 * i + 1],
			y: values[2 * i + 2],
		})),
		yaw: values[213],
		pitch: values[214],
		roll: values[215],
	};
}

export function decodeTrackedFaces({
	bytes,
}: {
	bytes: Buffer;
}): FacePropSample | null {
	if (
		bytes.length !== TRACKED_LANDMARK_BYTES &&
		bytes.length !== CAMERA_BYTES * 2 + 8
	)
		throw new Error("Unexpected tracked face packet.");
	const first = bytes.readUInt32LE(0),
		second = bytes.readUInt32LE(4);
	const face = decodeMultiFace({ bytes: bytes.subarray(8) });
	if (
		Boolean(first) !== Boolean(face) ||
		Boolean(second) !== Boolean(face?.secondary) ||
		(second && second === first)
	)
		throw new Error("Invalid face identifiers.");
	if (!face) return null;
	return {
		...face,
		trackId: first - 1,
		...(face.secondary
			? { secondary: { ...face.secondary, trackId: second - 1 } }
			: {}),
	};
}

export function decodeMultiFace({
	bytes,
}: {
	bytes: Buffer;
}): FacePropSample | null {
	const size = bytes.length / 2;
	if (size !== LANDMARK_BYTES && size !== CAMERA_BYTES)
		throw new Error("Unexpected multi-face packet size.");
	const first = decodeLandmarks({ bytes: bytes.subarray(0, size) });
	const secondary = decodeLandmarks({ bytes: bytes.subarray(size) });
	if (!secondary) return first;
	if (!first) throw new Error("Missing primary face.");
	return { ...first, secondary };
}

export function decodePanelFaces({
	bytes,
	projected,
	mesh = false,
}: {
	bytes: Buffer;
	projected: boolean;
	mesh?: boolean;
}): FacePropSample | null {
	const size = projected ? CAMERA_BYTES : LANDMARK_BYTES;
	if (
		(mesh && !projected) ||
		bytes.length !== panelSlotCount * (size + (mesh ? panelMeshBytes : 0))
	)
		throw new Error("Unexpected panel packet size.");
	const faces: FacePropSample[] = [];
	for (let i = 0; i < panelSlotCount; i++) {
		const current = decodeLandmarks({
			bytes: bytes.subarray(i * size, (i + 1) * size),
		});
		const contour = mesh
			? readPanelContour({
					bytes,
					offset: panelSlotCount * size + i * panelMeshBytes,
					present: !!current,
				})
			: undefined;
		if (!current) continue;
		if (contour) current.contour = contour;
		if (faces.length !== i) throw new Error("Invalid panel face order.");
		faces.push(current);
	}
	const [first, ...peers] = faces;
	return first ? { ...first, peers } : null;
}

type Paths = NonNullable<ReturnType<typeof alignmentPaths>> & {
	faceRoot?: string;
	baseAlignment?: BaseAlignment;
};

export function hasSceneCamera({ paths }: { paths: Paths | undefined }) {
	if (
		!paths ||
		paths.baseAlignment === true ||
		paths.baseAlignment === "regions"
	)
		return false;
	const file = lstatSync(
		join(paths.faceRoot ?? paths.root, "effect-face-camera-v1.npz"),
		{ throwIfNoEntry: false }
	);
	return Boolean(file?.isFile() && file.size > 0 && file.size <= 4096);
}
function runtime({
	paths,
	cameraLibrary,
}: {
	paths: Paths;
	cameraLibrary?: string;
}) {
	const models = paths.faceRoot ?? paths.root;
	const camera = hasSceneCamera({ paths });
	const panel =
		paths.baseAlignment === "projected" || paths.baseAlignment === "regions";
	if (
		panel &&
		(!paths.faceRoot || (paths.baseAlignment === "projected" && !camera))
	) {
		throw new Error("Panel alignment requires the managed face pack.");
	}
	const captureFlags = [
		"--managed-frames",
		...(panel
			? ["--panel-alignment"]
			: paths.baseAlignment
				? ["--base-alignment"]
				: []),
		...(paths.faceRoot ? ["--effect-models", paths.faceRoot] : []),
	];
	const flags = [
		...captureFlags,
		...(camera ? ["--face-camera"] : []),
		...(camera && cameraLibrary ? ["--camera-library", cameraLibrary] : []),
	];
	const files = [
		paths.python,
		paths.script,
		...artifacts.map(([name]) => join(paths.root, name)),
		...facePack.map(({ name }) => join(models, name)),
		...(camera && cameraLibrary ? [cameraLibrary] : []),
	];

	const key = JSON.stringify([
		flags,
		files.map((file) => visionFileIdentity({ file })),
	]);
	return { camera, panel, key, flags, captureFlags };
}

export function prepareLandmarks({
	cameraLibrary,
	baseAlignment = false,
	paths = landmarkPaths({ baseAlignment }),
}: {
	cameraLibrary?: string;
	baseAlignment?: BaseAlignment;
	paths?: Paths;
}) {
	if (!paths) return;
	const { key, flags } = runtime({ paths, cameraLibrary });
	primeLandmarks({
		python: paths.python,
		args: [
			"-B",
			"-s",
			paths.script,
			"0",
			"0",
			paths.root,
			"--await-layout",
			...flags,
		],
		key,
	});
}

const sceneSlots = { sprite: 1, vertical: 2, portrait: 3 } as const;
export function startLandmarks({
	sceneCamera,
	panelScene,
	cameraLibrary,
	width,
	height,
	signal,
	baseAlignment = false,
	paths = landmarkPaths({ baseAlignment }),
	initialFrame = "native",
	lumi = false,
	continuousDetection = false,
	multiFace = false,
	landmarksOnly = false,
	trackIds = false,
	timeoutMs,
}: {
	width: number;
	height: number;
	signal: AbortSignal;
	baseAlignment?: BaseAlignment;
	paths?: Paths;
	initialFrame?: "native" | "timeline";
	lumi?: boolean;
	continuousDetection?: boolean;
	multiFace?: boolean;
	landmarksOnly?: boolean;
	trackIds?: boolean;
	sceneCamera?: keyof typeof sceneSlots;
	panelScene?: PanelScene;
	timeoutMs?: number;
	cameraLibrary?: string;
}) {
	signal.throwIfAborted();
	if (!paths)
		throw new Error(
			"Install the independent beauty runtime to enable face effects."
		);
	const {
		camera,
		panel,
		key: runtimeKey,
		flags,
		captureFlags,
	} = runtime({ paths, cameraLibrary });
	if (
		panel &&
		(camera === landmarksOnly ||
			trackIds ||
			!lumi ||
			!multiFace ||
			initialFrame !== "timeline")
	) {
		throw new Error("Panel alignment requires untagged timeline capture.");
	}
	if (panelScene && (!panel || !camera || sceneCamera !== "portrait"))
		throw new Error("Panel contour requires a portrait camera.");
	if (trackIds && !multiFace)
		throw new Error("Tracking IDs require two-face landmarks.");
	const compactScene =
		sceneCamera === "vertical" &&
		!!paths.faceRoot &&
		!panel &&
		multiFace &&
		continuousDetection &&
		!trackIds;
	if (
		sceneCamera &&
		(!camera ||
			landmarksOnly ||
			(!lumi && !compactScene) ||
			initialFrame !== "timeline")
	)
		throw new Error("Scene effects require calibrated timeline landmarks.");
	const skipCamera = camera && landmarksOnly;
	const packetSize =
		(camera && !landmarksOnly ? CAMERA_BYTES : LANDMARK_BYTES) *
			(panel ? panelSlotCount : multiFace ? 2 : 1) +
		(trackIds ? 8 : 0) +
		(panelScene ? panelSlotCount * panelMeshBytes : 0);
	if (!validVisionSize({ width, height }))
		throw new Error("Invalid effect face dimensions.");
	const args = [
		"-B",
		"-s",
		paths.script,
		String(width),
		String(height),
		paths.root,
		initialFrame,
		...(skipCamera ? captureFlags : flags),
		...(sceneCamera ? ["--scene-camera", sceneCamera] : []),
		...(lumi ? ["--lumi-face"] : []),
		...(multiFace ? ["--multi-face"] : []),
		...(trackIds ? ["--track-ids"] : []),
		...(continuousDetection && !lumi ? ["--continuous-detection"] : []),
		...(panelScene ? ["--panel-mesh", panelScene.file, panelScene.sha256] : []),
	];
	const captureKey = panelScene
		? JSON.stringify([
				runtimeKey,
				panelScene,
				panelIdentity({ root: paths.root, scene: panelScene }),
			])
		: runtimeKey;
	const key = JSON.stringify([args, captureKey]);
	// The deferred worker reads two little-endian dimensions and the capture mode before its first frame.
	const layout = Buffer.alloc(5);
	layout.writeUInt16LE(width);
	layout.writeUInt16LE(height, 2);
	layout[4] =
		Number(initialFrame === "timeline") |
		(lumi ? 2 : continuousDetection ? 4 : 0) |
		(multiFace ? 8 : 0) |
		(landmarksOnly ? 16 : 0) |
		(trackIds ? 32 : 0) |
		(sceneCamera ? sceneSlots[sceneCamera] << 6 : 0);
	const sample = landmarkSampler({
		width,
		height,
		lumi,
		multiFace,
		portrait: sceneCamera === "portrait",
	});
	const worker = acquireLandmarks({
		capture: { key: captureKey, layout },
		python: paths.python,
		args,
		key,
		signal,
		packetSize,
		timeoutMs,
		compact: !!sample,
	});
	let busy = false;
	return {
		close: worker.close,
		async read({ input }: { input: Uint8Array }) {
			if (busy) throw new Error("Effect landmark worker is busy.");
			if (!(input instanceof Uint8Array) || input.length !== width * height * 4)
				throw new Error("Invalid effect face input.");
			busy = true;
			try {
				const bytes = await worker.read({
					input: sample ? sample({ input }) : input,
				});
				signal.throwIfAborted();
				if (panel)
					return decodePanelFaces({
						bytes,
						projected: camera,
						mesh: !!panelScene,
					});
				if (trackIds) return decodeTrackedFaces({ bytes });
				return multiFace
					? decodeMultiFace({ bytes })
					: decodeLandmarks({ bytes });
			} catch (error) {
				worker.abort();
				throw error;
			} finally {
				busy = false;
			}
		},
	};
}
