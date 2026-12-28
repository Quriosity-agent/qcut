import { dirname, join } from "node:path";
import { lstatSync } from "node:fs";
import { managedTrackerRoot, trackerFiles } from "./tracker-paths.js";
import { startCapture, focusPaths, decodeMesh } from "./focus-stream.js";
import { LANDMARK_BYTES, decodeLandmarks } from "./effect-landmarks.js";
import { meshLayout } from "./tint-surface.js";
import type { FacePropSample } from "./face-prop-transform.js";
import {
	panelMeshBytes,
	panelResources,
	readPanelContour,
} from "./panel-packet.js";
import { qcutManagedEffectPackageRoot } from "../jianying-effect/catalog.js";
import {
	PORTRAIT_FLOW,
	type PortraitFlowProfile,
} from "./portrait-transfer-presets.js";

import type { CartoonAttributes } from "./portrait-transfer-paint.js";

interface Mode {
	layout: PortraitFlowProfile["layout"];
}
export const flowTexture = { width: 512, height: 512, stream: true };
const textureBytes = flowTexture.width * flowTexture.height * 4;
const planeBytes = 24 + textureBytes * 2;
const meshEnd = LANDMARK_BYTES + meshLayout({ crowd: true }).packetBytes;
const cartoonHeader = meshEnd + 12;
const agedHeader = 4 + 2 * panelMeshBytes;
interface FlowPlane {
	matrix: number[];
	color: Buffer;
	flow: Buffer;
	contour?: Buffer;
}
export interface PortraitSample extends FacePropSample {
	attributes?: CartoonAttributes;
	portraits: readonly FlowPlane[];
}

export function portraitFlowPaths({ layout }: Mode) {
	const paths = focusPaths({ mesh: true });
	if (!paths) return;
	const feature = layout === "cartoon" ? "effect-cartoon" : "effect-aged";
	const folder = managedTrackerRoot({ feature });
	const head = managedTrackerRoot({ feature: "effect-head" });
	if (!folder || !head) return;
	const base = dirname(paths.script);
	const script = join(base, "effect_portrait_flow.py");
	const files = [
		script,
		join(base, "effect_head.py"),
		join(base, "effect_baoman.py"),
		join(base, "effect_style_session.py"),
		...(layout === "cartoon"
			? [
					join(base, "effect_portrait_attributes.py"),
					join(base, "effect_mask_network.py"),
				]
			: []),
		...trackerFiles({ feature }).map(({ name }) => join(folder, name)),
		...trackerFiles({ feature: "effect-head" }).map(({ name }) =>
			join(head, name)
		),
	];
	const flags: string[] = [];
	if (layout === "aged") {
		const profile = PORTRAIT_FLOW.find((p) => p.layout === layout);
		const root = qcutManagedEffectPackageRoot();
		const panel = panelResources(paths);
		if (!profile || !root || !panel) return;
		const scene = profile.files[1];
		const path = join(
			root,
			profile.effectId,
			profile.packageHash,
			...scene.segments
		);
		files.push(
			...panel,
			path,
			join(paths.root, "features-corners-v1.npz"),
			...[
				"effect_panel_mesh",
				"features_geometry",
				"features_assets",
				"eye_support",
				"eye_trig",
			].map((n) => join(base, n + ".py"))
		);
		flags.push("--panel-mesh", path, scene.sha256);
	}
	if (
		files.some((file) => !lstatSync(file, { throwIfNoEntry: false })?.isFile())
	)
		return;
	return {
		...paths,
		script,
		files: [...paths.files, paths.script, ...files],
		flags: [
			...paths.flags,
			"--head-models",
			head,
			"--portrait-mode",
			layout,
			"--portrait-models",
			folder,
			...flags,
		],
	};
}

export function portraitBytes({ layout }: Mode) {
	return layout === "aged"
		? agedHeader + 2 * planeBytes
		: cartoonHeader + planeBytes;
}

let clearPlanes: Buffer | undefined;
export function decodePortraitFlow({
	layout,
	bytes,
}: Mode & { bytes: Buffer }): PortraitSample | null {
	if (bytes.length !== portraitBytes({ layout }))
		throw new RangeError("Unexpected portrait flow packet size.");
	let count = 0;
	let tracked: FacePropSample = { points: [] };
	let attributes: CartoonAttributes | undefined;
	let offset = agedHeader;
	const contours: (Buffer | undefined)[] = [];
	if (layout === "aged") {
		count = bytes.readUInt32LE(0);
		if (count > 2) throw new RangeError("Too many portrait flow subjects.");
		for (let i = 0; i < 2; i++)
			contours.push(
				readPanelContour({
					bytes,
					offset: 4 + i * panelMeshBytes,
					present: i < count,
				})
			);
	} else {
		offset = cartoonHeader;
		const pose = decodeLandmarks({ bytes: bytes.subarray(0, LANDMARK_BYTES) });
		const mask = decodeMesh({
			bytes: bytes.subarray(LANDMARK_BYTES, meshEnd),
			crowd: true,
		});
		if (
			Boolean(pose) !== Boolean(mask) ||
			bytes.readFloatLE(LANDMARK_BYTES) > 1
		)
			throw new RangeError("Unpaired cartoon mesh.");
		const trackId = bytes.readUInt32LE(meshEnd);
		const gender = bytes.readInt32LE(meshEnd + 4);
		const expType = bytes.readUInt32LE(meshEnd + 8);
		if (pose && mask) {
			if ((gender !== -1 && gender !== 1 && gender !== 2) || expType > 6)
				throw new RangeError("Invalid portrait attributes.");
			attributes = { trackId, gender, expType };
			tracked = {
				...pose,
				trackId,
				maskSurface: bytes.subarray(LANDMARK_BYTES + 4, meshEnd),
			};
			count = gender === -1 ? 0 : 1;
		} else if (trackId || gender || expType)
			throw new RangeError("Orphaned portrait attributes.");
	}
	const portraits: FlowPlane[] = [];
	for (let i = 0; i < count; i++) {
		const matrix = Array.from({ length: 6 }, (_, n) =>
			bytes.readFloatLE(offset + 4 * n)
		);
		const [a, b, , d, e] = matrix;
		if (
			!matrix.every((value) => Math.abs(value) <= 65536) ||
			a * e - b * d <= 0
		)
			throw new RangeError("Invalid flow projection.");
		const color = bytes.subarray(offset + 24, offset + 24 + textureBytes);
		const flow = bytes.subarray(
			offset + 24 + textureBytes,
			offset + planeBytes
		);
		portraits.push({ matrix, color, flow, contour: contours[i] });
		offset += planeBytes;
	}
	if (offset < bytes.length) {
		clearPlanes ??= Buffer.alloc(2 * planeBytes);
		if (
			!bytes
				.subarray(offset)
				.equals(clearPlanes.subarray(0, bytes.length - offset))
		)
			throw new Error("Orphaned flow texture.");
	}
	return count || attributes ? { ...tracked, attributes, portraits } : null;
}

export function startPortraitFlow({
	layout,
	...options
}: Mode & { width: number; height: number; signal: AbortSignal }) {
	const resolved = portraitFlowPaths({ layout });
	if (!resolved)
		throw new Error("Install the portrait flow packs in Model Manager.");
	return startCapture({
		...options,
		resolved,
		detail: true,
		mesh: true,
		packetSize: portraitBytes({ layout }),
		decode: ({ bytes }) => decodePortraitFlow({ layout, bytes }),
	});
}
