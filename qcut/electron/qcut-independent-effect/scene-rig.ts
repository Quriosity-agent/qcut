import {
	meshObjects,
	meshFloats,
	multiplySkinTransforms,
} from "./skinned-mesh.js";

export interface RigNode {
	parent?: number;
	position: Float32Array;
	rotation: Float32Array;
	scale: Float32Array;
}

function validate(value: boolean): asserts value {
	if (!value) throw new RangeError("Invalid scene transform.");
}

export function sceneRig({ bytes }: { bytes: Buffer }) {
	const nodes = new Map<number, RigNode>();
	const records = meshObjects({ bytes, limit: 2048, sparseIds: true });
	validate(records[0].type === 0x0e14f7b3);
	for (const { id, type, fields } of records) {
		if (type !== 0x9405bd61) continue;
		const field = fields();
		const parent = field.has(0x143c538f)
			? field(0x143c538f, 32).readUInt32LE()
			: undefined;
		const position = meshFloats(field(0xaaf52b45, 7));
		const rotation = meshFloats(field(0x6e4174bc, 15));
		const scale = meshFloats(field(0xf6617af8, 7));
		validate(
			position.length === 3 && rotation.length === 4 && scale.length === 3
		);
		nodes.set(id, { parent, position, rotation, scale });
	}
	return nodes;
}

export function localTransform({ position, rotation, scale }: RigNode) {
	const [x, y, z, w] = rotation;
	const [a, b, c] = scale;
	validate(Math.abs(Math.hypot(x, y, z, w) - 1) < 0.002);
	return new Float32Array([
		a * (1 - 2 * (y * y + z * z)),
		a * 2 * (x * y + w * z),
		a * 2 * (x * z - w * y),
		0,
		b * 2 * (x * y - w * z),
		b * (1 - 2 * (x * x + z * z)),
		b * 2 * (y * z + w * x),
		0,
		c * 2 * (x * z + w * y),
		c * 2 * (y * z - w * x),
		c * (1 - 2 * (x * x + y * y)),
		0,
		position[0],
		position[1],
		position[2],
		1,
	]);
}

export function rigTransforms({
	nodes,
	anchor,
	ids,
}: {
	nodes: ReadonlyMap<number, RigNode>;
	anchor: number;
	ids: readonly number[];
}) {
	validate(nodes.has(anchor));
	const cache = new Map<number, Float32Array>([
		[
			anchor,
			new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
		],
	]);
	function resolve({ id, depth }: { id: number; depth: number }): Float32Array {
		const hit = cache.get(id);
		if (hit) return hit;
		const node = nodes.get(id);
		validate(node?.parent !== undefined && depth < 64);
		const local = localTransform(node);
		const matrix = multiplySkinTransforms({
			left: resolve({ id: node.parent, depth: depth + 1 }),
			right: local,
		});
		cache.set(id, matrix);
		return matrix;
	}
	return ids.map((id) => resolve({ id, depth: 0 }));
}

export function cameraTransforms({
	camera,
	local,
}: {
	camera: readonly number[];
	local: readonly Float32Array[];
}) {
	validate(camera.length === 12 && camera.every(Number.isFinite));
	const rows = new Float32Array(12 * local.length);
	for (const [part, m] of local.entries()) {
		for (let row = 0; row < 3; row++) {
			const b = row * 3;
			for (let c = 0; c < 4; c++) {
				const k = 4 * c;
				rows[part * 12 + row * 4 + c] =
					camera[b] * m[k] +
					camera[b + 1] * m[k + 1] +
					camera[b + 2] * m[k + 2] +
					(c === 3 ? camera[9 + row] : 0);
			}
		}
	}
	return rows;
}
