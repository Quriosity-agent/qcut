import { indexedMeshData } from "./layer-vertex.js";
import { vertexHalf } from "./layer-vat.js";

const columns = 1024;
const rowsPerPose = 3;
const pieces = columns * rowsPerPose;
const poseCount = 120;
const texelBytes = 8;
const atlasLength = pieces * poseCount * texelBytes;

function posePixels({ bytes }: { bytes: Buffer }) {
	const start = bytes.length - atlasLength;
	if (
		start < 12 ||
		bytes.readUInt32LE(start - 12) !== columns ||
		bytes.readUInt32LE(start - 8) !== rowsPerPose * poseCount ||
		bytes.readUInt32LE(start - 4) !== 3
	)
		throw new RangeError("Invalid shard pose texture.");
	return bytes.subarray(start);
}

// Each shard has a shared pose. Keep only the current 3 rows of half-float data
// in the stream and carry the shard index in the tightly packed vertex layout.
export function shardMesh({
	mesh,
	poses,
}: {
	mesh?: Buffer;
	poses?: readonly Buffer[];
}) {
	if (!mesh || poses?.length !== 2) throw new Error("Missing shard geometry.");
	const [position, rotation] = poses.map((bytes) => posePixels({ bytes }));
	const { start, vertices, indices } = indexedMeshData({
		bytes: mesh,
		stride: 29,
	});
	const texture = { width: columns, height: rowsPerPose * 7, stream: true };
	const bytes = Buffer.alloc(texture.width * texture.height * 4);
	const slots = new Float32Array(
		bytes.buffer,
		bytes.byteOffset,
		bytes.length / 4
	);
	const points = Buffer.alloc(vertices * 16);
	for (let i = 0; i < vertices; i++) {
		const base = start + i * 116;
		const values = Array.from({ length: 11 }, (_, k) =>
			mesh.readFloatLE(base + k * 4)
		);
		if (!values.every(Number.isFinite))
			throw new RangeError("Invalid shard vertex.");
		const [x, y, z, u, v, column, row, pivotX, , pivotY, pivotZ] = values;
		const at = i * 16;
		if (!row) {
			// The final two triangles encode the bounds and carry no UVs.
			points.writeFloatLE(-1, at + 12);
			continue;
		}
		const horizontal = Math.floor(column * columns);
		const vertical = Math.floor((1 - row) * rowsPerPose * poseCount);
		if (
			horizontal < 0 ||
			horizontal >= columns ||
			vertical < 0 ||
			vertical >= rowsPerPose ||
			z !== 0 ||
			pivotZ !== 1 ||
			Math.abs(x * 0.1 + 0.5 - u) > 1e-5 ||
			Math.abs(y * 0.1 + 0.5 - v) > 1e-5
		)
			throw new RangeError("Invalid shard pose coordinate.");
		points.writeFloatLE(x - pivotX, at);
		points.writeFloatLE(y - pivotY, at + 4);
		points.writeFloatLE(x, at + 8);
		const piece = horizontal + vertical * columns;
		points.writeFloatLE(piece, at + 12);
		slots[6 * pieces + piece] = pivotY;
	}
	let current = -1;
	function update({ frame }: { frame: number }) {
		if (!Number.isInteger(frame) || frame < 0 || frame >= poseCount)
			throw new RangeError("Invalid shard frame.");
		if (frame === current) return;
		for (let j = 0; j < pieces; j++) {
			const at = (frame * pieces + j) * texelBytes;
			// Vanished pieces are stored as three NaNs. Never upload a NaN to GL.
			if (
				(position.readUInt16LE(at) & 0x7fff) > 0x7c00 &&
				(position.readUInt16LE(at + 2) & 0x7fff) > 0x7c00 &&
				(position.readUInt16LE(at + 4) & 0x7fff) > 0x7c00
			) {
				slots[j] = 100;
				continue;
			}
			for (let k = 0; k < 3; k++) {
				slots[k * pieces + j] = vertexHalf({ bytes: position, at: at + k * 2 });
				slots[(3 + k) * pieces + j] = vertexHalf({
					bytes: rotation,
					at: at + k * 2,
				});
			}
		}
		current = frame;
	}
	return {
		data: { texture, bytes, slots },
		geometry: { points, indices },
		update,
	};
}
