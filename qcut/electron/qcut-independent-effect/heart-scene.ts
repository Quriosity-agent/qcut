import type { Basis, Vec } from "./face-rotation.js";
import { localTransform, sceneRig, type RigNode } from "./scene-rig.js";

const orientationHeader = Buffer.concat([
	Buffer.from("localOrientation"),
	Buffer.from("b1ce36980f000000", "hex"),
]);
const poolSize = 17;

export interface HeartRig {
	offsets: [Vec, Vec];
	directions: [Vec, Vec];
	pool: Basis[];
}

// Each prefab instance in the scene overrides its own starting rotation.
function rotations({ bytes }: { bytes: Buffer }) {
	const pool: Basis[] = [];
	let cursor = 0;
	while (cursor < bytes.length) {
		const index = bytes.indexOf(orientationHeader, cursor);
		if (index < 0) break;
		const start = index + orientationHeader.length;
		cursor = start + 16;
		if (cursor > bytes.length || pool.length >= poolSize)
			throw new Error("Invalid heart scene field count.");
		const rotation = Float32Array.from({ length: 4 }, (_, i) =>
			bytes.readFloatLE(start + 4 * i)
		);
		if (!rotation.every(Number.isFinite))
			throw new Error("Invalid heart scene value.");
		const m = localTransform({
			rotation,
			position: new Float32Array(3),
			scale: Float32Array.of(1, 1, 1),
		});
		pool.push([
			[m[0], m[1], m[2]],
			[m[4], m[5], m[6]],
			[m[8], m[9], m[10]],
		]);
	}
	if (pool.length !== poolSize) throw new Error("Incomplete heart scene.");
	return pool;
}

export function readHeartRig({
	bytes,
	nodes = sceneRig({ bytes }),
}: {
	bytes: Buffer;
	nodes?: ReadonlyMap<number, RigNode>;
}): HeartRig {
	function position({ id, parent }: { id: number; parent: number }): Vec {
		const node = nodes.get(id);
		if (!node || node.parent !== parent)
			throw new Error("Invalid heart emitter hierarchy.");
		const [x, y, z] = node.position;
		const distance = Math.hypot(x, y, z);
		if (!Number.isFinite(distance) || distance < 1e-5 || distance > 16)
			throw new Error("Invalid heart emitter position.");
		return [x, y, z];
	}
	return {
		offsets: [position({ id: 9, parent: 8 }), position({ id: 10, parent: 8 })],
		directions: [
			position({ id: 14, parent: 9 }),
			position({ id: 15, parent: 10 }),
		],
		pool: rotations({ bytes }),
	};
}
