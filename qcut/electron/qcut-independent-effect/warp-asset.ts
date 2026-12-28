import type { WarpOverlay } from "./warp-overlay.js";
import type { SeekFaceProfile } from "./seek-face.js";
import { readEffectAsset } from "./texture-asset.js";

interface Resource {
	size: number;
	sha256: string;
}
export interface WarpProfile
	extends Omit<SeekFaceProfile, "rig" | "kind" | "requiresMatte"> {
	kind: "face-warp";
	requiresMatte: false;
	input: number;
	gain: number;
	compression?: boolean;
	skin?: Resource & { name: string; gain: number };
	overlay?: WarpOverlay;
	boundary: Resource;
	organ: Resource;
}
export interface Displacement {
	offsets: Float32Array;
	cells: Uint8Array;
}
export interface WarpField extends Displacement {
	triangles: Uint16Array;
}
export interface WarpTemplate {
	x: Float32Array;
	y: Float32Array;
	reference: Float32Array;
	organ: WarpField;
	boundary: WarpField;
}

const template = {
	size: 6884,
	sha256: "6e7b1124a713b69d154264836b2f15c743725b97b7b8bac71fbe1280b4265b4f",
};
function fail(): never {
	throw new Error("Invalid face deformation data.");
}

function floatValue({ bytes, offset }: { bytes: Buffer; offset: number }) {
	const value = bytes.readFloatLE(offset);
	if (!Number.isFinite(value) || Math.abs(value) > 32768) fail();
	return value;
}

export function readDisplacement({
	bytes,
	part,
	columns,
	rows,
}: {
	bytes: Buffer;
	part: "boundary" | "organ";
	columns: number;
	rows: number;
}): Displacement {
	if (![columns, rows].every((v) => Number.isInteger(v) && v >= 2 && v <= 256))
		fail();
	const name = "merge_" + part;
	// Some scenes serialize an extra 16-byte object identifier before the field name.
	const identified =
		bytes.length >= 160 &&
		bytes.readUInt32LE(108) === 0x7c978a2e &&
		bytes.readUInt32LE(112) === 24 &&
		bytes.readUInt32LE(116) === 0x7c85fe0e &&
		bytes.readUInt32LE(120) === 36;
	const label = identified ? 160 : 128;
	const start = label + 20 + name.length;
	if (
		bytes.length < start + 20 ||
		bytes.readUInt32LE(label - 4) !== name.length ||
		bytes.toString("utf8", label, label + name.length) !== name
	)
		fail();
	const count = bytes.readUInt32LE(start - 4);
	const positions = start + 8 * count + 20;
	const length = columns * rows;
	if (
		count > length ||
		bytes.length !== positions + count * 4 ||
		bytes.readUInt32LE(positions - 4) !== count
	)
		fail();
	const offsets = new Float32Array(length * 2);
	const cells = new Uint8Array(length);
	const seen = new Uint8Array(length);
	for (let i = 0; i < count; i++) {
		const k = bytes.readUInt32LE(positions + i * 4);
		if (k >= length || seen[k]) fail();
		seen[k] = 1;
		offsets[k * 2] = floatValue({ bytes, offset: start + 8 * i });
		offsets[k * 2 + 1] = floatValue({ bytes, offset: start + 8 * i + 4 });
		const left = k % columns !== 0;
		cells[k] = 1;
		if (left) cells[k - 1] = 1;
		if (k >= columns) {
			cells[k - columns] = 1;
			if (left) cells[k - columns - 1] = 1;
		}
	}
	return { offsets, cells };
}

export function parseWarpTemplate({
	bytes,
	boundary,
	organ,
}: {
	bytes: Buffer;
	boundary: Buffer;
	organ: Buffer;
}): WarpTemplate {
	if (bytes.length !== template.size) fail();
	function values({
		offset,
		count,
		axis = false,
	}: {
		offset: number;
		count: number;
		axis?: boolean;
	}) {
		if (bytes.readUInt32LE(offset - 4) !== (axis ? count : count / 2)) fail();
		const out = new Float32Array(count);
		for (let i = 0; i < count; i++) {
			out[i] = floatValue({ bytes, offset: offset + i * 4 });
			if (axis && i > 0 && out[i] <= out[i - 1]) fail();
		}
		return out;
	}
	const x = values({ offset: 0x118, count: 140, axis: true });
	const y = values({ offset: 0x35c, count: 146, axis: true });
	const reference = values({ offset: 0x5b8, count: 388 });
	function field({
		part,
		offset,
		count,
		data,
	}: {
		part: "boundary" | "organ";
		offset: number;
		count: number;
		data: Buffer;
	}) {
		if (bytes.readUInt32LE(offset - 4) !== count) fail();
		const triangles = new Uint16Array(count);
		for (let i = 0; i < count; i++) {
			const index = bytes.readUInt32LE(offset + i * 4);
			if (index >= reference.length / 2) fail();
			triangles[i] = index;
		}
		return {
			triangles,
			...readDisplacement({
				bytes: data,
				part,
				columns: x.length,
				rows: y.length,
			}),
		};
	}
	return {
		x,
		y,
		reference,
		boundary: field({
			part: "boundary",
			offset: 0xbdc,
			count: 396,
			data: boundary,
		}),
		organ: field({ part: "organ", offset: 0x1220, count: 561, data: organ }),
	};
}
export async function warpAssets({
	profile,
	signal,
}: {
	profile: Pick<
		WarpProfile,
		"effectId" | "packageHash" | "input" | "boundary" | "organ"
	>;
	signal?: AbortSignal;
}) {
	const { effectId, packageHash, input } = profile;
	if (!Number.isSafeInteger(input) || input < 0) fail();
	const shared = { effectId, packageHash, signal };
	const root = ["AmazingFeature", "resource", "warpX", input + "-input"];
	const [bytes, boundary, organ] = await Promise.all([
		readEffectAsset({
			...shared,
			...template,
			segments: [
				"AmazingFeature",
				"effects",
				"LumiFaceReshape",
				"warpX",
				"modelInfo.warpXModel",
			],
		}),
		readEffectAsset({
			...shared,
			...profile.boundary,
			segments: [...root, "merge_boundary.warpX"],
		}),
		readEffectAsset({
			...shared,
			...profile.organ,
			segments: [...root, "merge_organ.warpX"],
		}),
	]);
	if (!bytes || !boundary || !organ) return null;
	return parseWarpTemplate({ bytes, boundary, organ });
}
