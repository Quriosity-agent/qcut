import {
	meshObjects,
	meshVector,
	meshFloats,
	meshPalette,
	multiplySkinTransforms,
	type meshSurface,
} from "./skinned-mesh.js";

type Surface = ReturnType<typeof meshSurface>;
type NodeField = ReturnType<ReturnType<typeof meshObjects>[number]["fields"]>;

function localTransform({ field }: { field: NodeField }) {
	const [x, y, z, w] = meshFloats(field(0x6e4174bc, 15));
	const [a, b, c] = meshFloats(field(0xf6617af8, 7));
	const [tx, ty, tz] = meshFloats(field(0xaaf52b45, 7));
	return Float32Array.of(
		a * (1 - 2 * (y * y + z * z)),
		a * 2 * (x * y + z * w),
		a * 2 * (x * z - y * w),
		0,
		b * 2 * (x * y - z * w),
		b * (1 - 2 * (x * x + z * z)),
		b * 2 * (y * z + x * w),
		0,
		c * 2 * (x * z + y * w),
		c * 2 * (y * z - x * w),
		c * (1 - 2 * (x * x + y * y)),
		0,
		tx,
		ty,
		tz,
		1
	);
}

function posePalette({ scene, surface }: { scene: Buffer; surface: Surface }) {
	const nodes = new Map<number, { name: string; field: NodeField }>();
	for (const item of meshObjects({
		bytes: scene,
		limit: 64,
		sparseIds: true,
	})) {
		if (item.type !== 0x9405bd61) continue;
		const field = item.fields();
		const name = meshVector({ bytes: field(0x7c9b0c46, 0), width: 1 }).toString(
			"utf8"
		);
		nodes.set(item.id, { name, field });
	}
	return meshPalette(surface.field(0x7c9df43a, 2)).map(
		({ name, inverseBind }) => {
			let node = Array.from(nodes.values()).find((item) => item.name === name);
			let matrix = inverseBind;
			for (let i = 0; node && i < nodes.size; i++) {
				matrix = multiplySkinTransforms({
					left: localTransform({ field: node.field }),
					right: matrix,
				});
				if (node.name === "RootNode") return matrix;
				node = nodes.get(node.field(0x143c538f, 32).readUInt32LE());
			}
			throw new Error("Missing or cyclic avatar joint hierarchy.");
		}
	);
}

function transform({
	values,
	offset,
	matrix,
	point = false,
}: {
	values: Float32Array;
	offset: number;
	matrix: Float32Array;
	point?: boolean;
}) {
	const x = values[offset],
		y = values[offset + 1],
		z = values[offset + 2];
	for (let j = 0; j < 3; j++)
		values[offset + j] =
			x * matrix[j] +
			y * matrix[j + 4] +
			z * matrix[j + 8] +
			(point ? matrix[j + 12] : 0);
}

export function bindAvatar({
	surface,
	scene,
}: {
	surface: Surface;
	scene?: Buffer;
}) {
	const { attr, n, positions, normals, vertices } = surface;
	if (!attr.skin || attr.tangent === undefined)
		throw new Error("Invalid avatar binding.");
	const palette = scene ? posePalette({ scene, surface }) : null;
	const matrix = new Float32Array(16);
	for (let i = 0; i < n; i++) {
		const base = i * attr.stride;
		let sum = 0;
		matrix.fill(0);
		for (let j = 0; j < 4; j++) {
			const weight = vertices[base + attr.skin.weight + j];
			if (!weight) continue;
			sum += weight;
			if (!palette) continue;
			const item = palette[vertices[base + attr.skin.joint + j]];
			if (!item) throw new Error("Invalid avatar joint index.");
			for (let k = 0; k < 16; k++) matrix[k] += weight * item[k];
		}
		// Quantized rest weights are deliberately not renormalized before projection.
		if (Math.abs(sum - 1) > 0.005)
			throw new Error("Invalid avatar joint weights.");
		if (!palette) {
			if (sum === 1) continue;
			matrix[0] = sum;
			matrix[5] = sum;
			matrix[10] = sum;
		}
		transform({ values: positions, offset: 3 * i, matrix, point: true });
		transform({ values: normals, offset: 3 * i, matrix });
		transform({ values: vertices, offset: base + attr.tangent, matrix });
	}
}
