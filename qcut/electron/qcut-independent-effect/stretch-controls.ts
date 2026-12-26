import type { FacePropSample } from "./face-prop-transform.js";

export interface StretchRig {
	controls: Float32Array;
	moved: Float32Array;
	reference: Float32Array;
	anchors: Uint16Array;
	designHeight: number;
}

function checkedVector({
	bytes,
	offset,
	limit,
}: {
	bytes: Buffer;
	offset: number;
	limit: number;
}) {
	const count = bytes.readUInt32LE(offset + 8);
	if (!count || count > limit || offset + 12 + count * 8 > bytes.length)
		throw new Error("Invalid stretch control count.");
	const result = new Float32Array(count * 2);
	for (let i = 0; i < count * 2; i++) {
		const value = bytes.readFloatLE(offset + 12 + i * 4);
		if (!Number.isFinite(value) || Math.abs(value) > 65535)
			throw new Error("Invalid stretch coordinate.");
		result[i] = i % 2 ? -value : value;
	}
	return result;
}

export function readStretchRig({ bytes }: { bytes: Buffer }): StretchRig {
	const record = bytes.indexOf("FaceStretch_entity_1", "ascii");
	const marker = Buffer.from([0x28, 0xfd, 0x9f, 0xbc, 26, 0, 0, 0]);
	const start = bytes.indexOf(marker, record);
	const end = bytes.indexOf(marker, start + marker.length);
	const base = bytes.indexOf(marker, end + marker.length);
	const key = bytes.indexOf(
		Buffer.from([0x5f, 0x2c, 0x28, 0x6b, 22, 0, 0, 0]),
		base
	);
	if (
		record < 0 ||
		start <= record ||
		end <= start ||
		base <= end ||
		key <= base ||
		key + 12 > bytes.length
	)
		throw new Error("Missing stretch rig.");
	const controls = checkedVector({ bytes, offset: start, limit: 124 });
	const moved = checkedVector({ bytes, offset: end, limit: 124 });
	const reference = checkedVector({ bytes, offset: base, limit: 106 });
	const n = bytes.readUInt32LE(key + 8);
	const designHeight = bytes.readUInt32LE(
		base + 12 + reference.byteLength + 16
	);
	if (
		controls.length !== moved.length ||
		reference.length !== 212 ||
		n < 3 ||
		n > 106 ||
		key + 12 + 2 * n > bytes.length ||
		!designHeight ||
		designHeight > 16384
	)
		throw new Error("Unexpected stretch rig dimensions.");
	const anchors = Uint16Array.from({ length: n }, (_, i) =>
		bytes.readUInt16LE(key + 12 + 2 * i)
	);
	if (new Set(anchors).size !== n || anchors.some((id) => id >= 106))
		throw new Error("Invalid stretch landmark index.");
	return { controls, moved, reference, anchors, designHeight };
}

function interpolation({
	source,
	reference,
	anchors,
}: Pick<StretchRig, "anchors" | "reference"> & { source: Float32Array }) {
	const coefficients = new Float64Array((source.length / 2) * anchors.length);
	const weights = new Float64Array(anchors.length);
	for (let k = 0; k < source.length; k += 2) {
		const x = source[k],
			y = source[k + 1],
			start = (k / 2) * anchors.length;
		let sum = 0,
			cx = 0,
			cy = 0,
			match = -1;
		for (const [j, id] of anchors.entries()) {
			const px = reference[id * 2],
				py = reference[id * 2 + 1];
			const distance = Math.hypot(x - px, y - py);
			if (!distance) {
				match = j;
				break;
			}
			const weight = 1 / distance;
			weights[j] = weight;
			sum += weight;
			cx += weight * px;
			cy += weight * py;
		}
		if (match >= 0) {
			coefficients[start + match] = 1;
			continue;
		}
		cx /= sum;
		cy /= sum;
		let xx = 0,
			yy = 0,
			xy = 0;
		for (const [j, id] of anchors.entries()) {
			const dx = reference[id * 2] - cx,
				dy = reference[id * 2 + 1] - cy;
			xx += weights[j] * dx * dx;
			xy += weights[j] * dx * dy;
			yy += weights[j] * dy * dy;
		}
		const determinant = xx * yy - xy * xy;
		if (!(determinant > 0)) throw new Error("Singular stretch reference.");
		const ax = ((x - cx) * yy - (y - cy) * xy) / determinant;
		const ay = ((y - cy) * xx - (x - cx) * xy) / determinant;
		for (const [j, id] of anchors.entries()) {
			coefficients[start + j] =
				weights[j] *
				(1 / sum +
					ax * (reference[id * 2] - cx) +
					ay * (reference[id * 2 + 1] - cy));
		}
	}
	return coefficients;
}

// The inverse-distance fit depends only on authored geometry. Each new face is a matrix product.
export function stretchControls({
	rig,
	width,
	height,
}: {
	rig: StretchRig;
	width: number;
	height: number;
}) {
	const { anchors, reference, controls, moved } = rig;
	const from = interpolation({ source: controls, reference, anchors });
	const to = interpolation({ source: moved, reference, anchors });
	const count = controls.length / 2;
	function project({ sample }: { sample: FacePropSample }) {
		const result = new Float32Array((count + 4) * 4);
		for (let i = 0; i < count; i++) {
			let x = 0,
				y = 0,
				u = 0,
				v = 0;
			const start = i * anchors.length;
			for (const [j, id] of anchors.entries()) {
				const p = sample.points[id];
				x += from[start + j] * p.x;
				y += from[start + j] * (height - p.y);
				u += to[start + j] * p.x;
				v += to[start + j] * (height - p.y);
			}
			result[i * 4] = x;
			result[i * 4 + 1] = y;
			result[i * 4 + 2] = u;
			result[i * 4 + 3] = v;
		}
		result.set(
			[
				0,
				0,
				0,
				0,
				0,
				height,
				0,
				height,
				width,
				0,
				width,
				0,
				width,
				height,
				width,
				height,
			],
			count * 4
		);
		if (!result.every(Number.isFinite))
			throw new Error("Invalid projected stretch control.");
		return result;
	}
	return { project, count: count + 4 };
}
