import { qcutManagedEffectPackageRoot } from "../jianying-effect/catalog.js";
import { readHeartRig } from "./heart-scene.js";
import { contourIndices } from "./panel-contour.js";
import { readStretchRig } from "./stretch-controls.js";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { packEntries } from "../model-manager/manager.js";
import { artifactName } from "../model-manager/cache.js";
import { managedTrackerRoot } from "./tracker-paths.js";
import type { SeekFaceProfile } from "./seek-face.js";
import { readEffectAsset } from "./texture-asset.js";

export interface LiquifyProfile
	extends Omit<SeekFaceProfile, "rig" | "kind" | "requiresMatte"> {
	kind: "face-liquify";
	requiresMatte: false;
	stretch?: boolean;
	overlay?: "drops" | "wilt" | "heart-shots";
	scene: {
		size: number;
		sha256: string;
		directory?:
			| "AmazingFeature_reshape"
			| "AmazingFeature_distortion"
			| "AmazingFeature_reshape2d";
		panelContour?: boolean;
		firstProgram?: 1;
		secondProgram?: 0 | 1 | 2;
	};
}
export const faceVertices = 2270;
export const interiorVertices = 1454;
const baseVertices = 209;
export const maxSteps = 40;
export const actionStride = 9;
const arrayHeader = Buffer.from([0x78, 0x9b, 0xd6, 0xd7, 34, 0, 0, 0]);
const sceneLimit = 4 * 1024 * 1024;

export function subdivision({ bytes }: { bytes: Buffer }) {
	if (bytes.length !== (interiorVertices - baseVertices) * 6)
		throw new Error("Unexpected face subdivision length.");
	const indices = new Uint16Array(bytes.length / 2);
	for (let i = 0; i < indices.length; i += 3) {
		const a = bytes.readUInt16LE(i * 2);
		const b = bytes.readUInt16LE(i * 2 + 2);
		const c = bytes.readUInt16LE(i * 2 + 4);
		if (
			Math.max(a, b, c) >= baseVertices + i / 3 ||
			a === b ||
			b === c ||
			a === c
		)
			throw new Error("Invalid face subdivision.");
		indices[i] = a;
		indices[i + 1] = b;
		indices[i + 2] = c;
	}
	return indices;
}

// A scene contains both a reference to a named array and its typed payload.
function elementStride({
	bytes,
	cursor,
	name,
}: {
	bytes: Buffer;
	cursor: number;
	name: string;
}) {
	if (bytes.subarray(cursor, cursor + 8).equals(arrayHeader)) return 16;
	// Some FDV6 scenes use a single element type for the entire array.
	const key = bytes.readUInt32LE(cursor),
		kind = bytes.readUInt32LE(cursor + 4);
	if (name === "FDV6_Indices") return key === 0x6b282c5f && kind === 22 ? 2 : 0;
	return key === 0xcf7a586e && kind === 24 ? 4 : 0;
}

function arrayNumber({
	bytes,
	offset,
	stride,
}: {
	bytes: Buffer;
	offset: number;
	stride: number;
}) {
	if (stride === 2) return bytes.readUInt16LE(offset);
	if (stride === 4) return bytes.readFloatLE(offset);
	const type = bytes.readUInt32LE(offset + 4);
	const key = bytes.readUInt32LE(offset);
	if (type === 3 && key === 0xd66433a)
		return Number(bytes.readBigInt64LE(offset + 8));
	if (type === 5 && key === 0xae984700) return bytes.readDoubleLE(offset + 8);
	throw new Error("Unexpected face scene element.");
}

function numericArray({
	bytes,
	name,
	limit,
	occurrence = 0,
}: {
	bytes: Buffer;
	name: string;
	limit: number;
	occurrence?: number;
}) {
	let cursor = 0;
	while (cursor < bytes.length) {
		const start = bytes.indexOf(name, cursor, "ascii");
		if (start < 0) break;
		cursor = start + name.length;
		if (name.endsWith("_")) {
			while (
				cursor < bytes.length &&
				(bytes[cursor] === 95 || (bytes[cursor] >= 48 && bytes[cursor] <= 57))
			)
				cursor++;
		}
		if (cursor + 12 > bytes.length) break;
		const stride = elementStride({ bytes, cursor, name });
		if (!stride) continue;
		const count = bytes.readUInt32LE(cursor + 8);
		let offset = cursor + 12;
		if (count < 1 || count > limit || count * stride > bytes.length - offset)
			break;
		if (occurrence > 0) {
			occurrence--;
			cursor = offset + count * stride;
			continue;
		}
		const data = new Float32Array(count);
		for (let i = 0; i < count; i++) {
			data[i] = arrayNumber({ bytes, offset, stride });
			if (!Number.isFinite(data[i]) || Math.abs(data[i]) > 65535)
				throw new Error("Invalid face scene value.");
			offset += stride;
		}
		return data;
	}
	throw new Error("Missing or truncated face scene payload.");
}
export function liquifyActions({
	bytes,
	occurrence = 0,
}: {
	bytes: Buffer;
	occurrence?: number;
}) {
	if (bytes.length > sceneLimit) throw new Error("Oversized face scene.");
	if (!Number.isSafeInteger(occurrence) || occurrence < 0)
		throw new RangeError("Invalid action occurrence.");
	const actions = numericArray({
		bytes,
		name: "FS_V6Params_",
		occurrence,
		limit: maxSteps * actionStride,
	});
	if (actions.length % actionStride)
		throw new Error("Incomplete liquify action.");
	for (let k = 0; k < actions.length; k += actionStride) {
		const kind = actions[k],
			key = actions[k + 6],
			radius = actions[k + 7],
			intensity = actions[k + 8];
		if (
			!Number.isInteger(kind) ||
			kind < 0 ||
			kind > 2 ||
			!Number.isInteger(key) ||
			key < 0 ||
			key >= 106 ||
			radius <= 0 ||
			intensity < 0 ||
			intensity > 1
		)
			throw new Error("Invalid liquify action.");
	}
	return actions;
}
export function contourScene({
	profile,
	root = qcutManagedEffectPackageRoot(),
}: {
	profile: LiquifyProfile;
	root?: string | null;
}) {
	if (
		!root ||
		!profile.scene.directory ||
		(!profile.scene.panelContour &&
			profile.overlay !== "wilt" &&
			profile.scene.directory !== "AmazingFeature_reshape2d")
	)
		throw new Error("Missing contour scene.");
	return {
		file: join(
			root,
			profile.effectId,
			profile.packageHash,
			profile.scene.directory,
			"main.scene"
		),
		sha256: profile.scene.sha256,
	};
}
export function liquifyScene({
	bytes,
	occurrence,
}: {
	bytes: Buffer;
	occurrence?: number;
}) {
	const actions = liquifyActions({ bytes, occurrence });
	const layout = numericArray({ bytes, name: "FDV6_Indices", limit: 13416 });
	if (
		layout.length !== 13416 ||
		layout.some((v) => !Number.isInteger(v) || v < 0 || v >= faceVertices)
	)
		throw new Error("Invalid liquify surface.");
	return { actions, indices: Uint16Array.from(layout) };
}
export async function liquifyAssets({
	profile,
	signal,
}: {
	profile: LiquifyProfile;
	signal?: AbortSignal;
}) {
	signal?.throwIfAborted();
	const feature = "effect-liquify";
	const root = managedTrackerRoot({ feature });
	if (!root) return null;
	const [entry] = packEntries({ feature });
	const [table, scene] = await Promise.all([
		readFile(join(root, artifactName({ entry })), { signal }),
		readEffectAsset({
			effectId: profile.effectId,
			packageHash: profile.packageHash,
			segments: [profile.scene.directory ?? "AmazingFeature", "main.scene"],
			...profile.scene,
			signal,
		}),
	]);
	if (
		!scene ||
		createHash("sha256").update(table).digest("hex") !== entry.sha256
	)
		return null;
	return {
		...liquifyScene({ bytes: scene, occurrence: profile.scene.firstProgram }),
		heart:
			profile.overlay === "heart-shots"
				? readHeartRig({ bytes: scene })
				: undefined,
		contour:
			profile.scene.directory === "AmazingFeature_reshape2d"
				? contourIndices({ bytes: scene, makeup: true })
				: profile.scene.panelContour || profile.overlay === "wilt"
					? contourIndices({ bytes: scene })
					: undefined,
		secondary:
			profile.scene.secondProgram !== undefined
				? liquifyActions({
						bytes: scene,
						occurrence: profile.scene.secondProgram,
					})
				: undefined,
		triples: subdivision({ bytes: table }),
		stretch: profile.stretch ? readStretchRig({ bytes: scene }) : undefined,
	};
}
