/** One V2 sticker surface with a local joint palette. */
export interface SkinnedMesh {
	positions: Float32Array;
	normals: Float32Array;
	uv: Float32Array;
	joints: Uint8Array;
	weights: Float32Array;
	indices: Uint16Array;
	bones: { name: string; inverseBind: Float32Array }[];
}

function check(valid: boolean): asserts valid {
	if (!valid) throw new RangeError("Invalid sticker mesh.");
}

class Reader {
	offset = 0;
	constructor(readonly bytes: Buffer) {}
	take(length: number) {
		const start = this.offset;
		this.offset += length;
		check(length >= 0 && this.offset <= this.bytes.length);
		return this.bytes.subarray(start, this.offset);
	}
	uint() {
		return this.take(4).readUInt32LE();
	}
	end() {
		check(this.offset === this.bytes.length);
	}
}

function object(reader: Reader, inline = false) {
	const fields = new Map<number, Buffer>();
	if (!inline) check(reader.uint() === 2);
	const count = reader.uint();
	check(count <= 64);
	for (let i = 0; i < count; i++) {
		const key = reader.uint();
		const size = reader.uint();
		reader.uint();
		// Attributes can carry an empty second name field.
		check(size >= 8 && (!fields.has(key) || key === 0x7c9b0c46));
		fields.set(key, reader.take(size - 4));
	}
	function read(key: number, tag: number) {
		const value = fields.get(key);
		check(value !== undefined && value.readUInt32LE() === tag);
		return value.subarray(4);
	}
	return Object.assign(read, { has: (key: number) => fields.has(key) });
}

function records({
	bytes,
	type,
	limit,
}: {
	bytes: Buffer;
	type: number;
	limit: number;
}) {
	const reader = new Reader(bytes);
	const count = reader.uint();
	check(count > 0 && count <= limit);
	const entries = Array.from({ length: count }, () => {
		check(reader.uint() === type);
		return object(reader);
	});
	reader.end();
	return entries;
}

function vector({ bytes, width }: { bytes: Buffer; width: number }) {
	check(bytes.readUInt32LE() * width === bytes.length - 4);
	return bytes.subarray(4);
}

function floats(bytes: Buffer) {
	check(bytes.length % 4 === 0);
	const values = new Float32Array(bytes.length / 4);
	for (let i = 0; i < values.length; i++) {
		values[i] = bytes.readFloatLE(i * 4);
		check(Number.isFinite(values[i]));
	}
	return values;
}

function palette(bytes: Buffer) {
	const reader = new Reader(bytes);
	const skin = object(reader, true);
	reader.end();
	return records({
		bytes: skin(0x0735ee7c, 34),
		type: 0x0d78c0c9,
		limit: 48,
	}).map((field) => {
		const name = vector({ bytes: field(0x7c9b0c46, 0), width: 1 }).toString(
			"utf8"
		);
		const matrix = field(0xcabe0d16, 10);
		check(name.length > 0 && name.length <= 256 && matrix.length === 64);
		return { name, inverseBind: floats(matrix) };
	});
}

function layout({
	bytes,
	allowUntextured,
}: {
	bytes: Buffer;
	allowUntextured: boolean;
}) {
	const attributes = new Map<number, { offset: number; size: number }>();
	let stride = 0;
	for (const field of records({ bytes, type: 0x904eef68, limit: 32 })) {
		const kind = field(0x015bc5b9, 1).readUInt32LE();
		const offset = field(0x123b4b4c, 3).readUInt32LE() / 4;
		const size = field(0xbbbdb541, 3).readUInt32LE();
		check(
			field(0xf62a2538, 3).readUInt32LE() === 0 &&
				Number.isInteger(offset) &&
				offset === stride &&
				size <= 4 &&
				!attributes.has(kind)
		);
		attributes.set(kind, { offset, size });
		stride += size;
	}
	function offset({ kind, size }: { kind: number; size: number }) {
		const attr = attributes.get(kind);
		check(attr?.size === size);
		return attr.offset;
	}
	return {
		stride,
		position: offset({ kind: 0, size: 3 }),
		tangent:
			attributes.get(2)?.size === 4 ? attributes.get(2)?.offset : undefined,
		binormal:
			attributes.get(18)?.size === 3 ? attributes.get(18)?.offset : undefined,
		normal: offset({ kind: 1, size: 3 }),
		uv:
			allowUntextured && !attributes.has(6)
				? null
				: offset({ kind: 6, size: 2 }),
		skin:
			attributes.has(4) || attributes.has(5)
				? {
						joint: offset({ kind: 4, size: 4 }),
						weight: offset({ kind: 5, size: 4 }),
					}
				: null,
	};
}

export {
	palette as meshPalette,
	records as meshRecords,
	vector as meshVector,
	floats as meshFloats,
};

export function meshObjects({
	bytes,
	limit = 1,
	sparseIds = false,
}: {
	bytes: Buffer;
	limit?: number;
	sparseIds?: boolean;
}) {
	check(
		bytes.length <= 16 * 1024 * 1024 &&
			bytes.subarray(0, 20).equals(Buffer.from("%SerializedFormat%@\n"))
	);
	const reader = new Reader(bytes);
	reader.take(20);
	check(reader.uint() === 2);
	const count = reader.uint();
	check(count > 0 && count <= limit && count <= (sparseIds ? 2048 : 64));
	reader.take(36);
	let previous = 0;
	const directory = Array.from({ length: count }, (_, index) => {
		const id = reader.uint();
		check(sparseIds ? id > previous : id === index + 1);
		previous = id;
		const type = reader.uint();
		const size = reader.uint();
		check(size >= 12);
		return { id, type, size };
	});
	const items = directory.map(({ id, type, size }) => {
		const body = new Reader(reader.take(size));
		check(body.uint() === type);
		return {
			id,
			type,
			fields() {
				const record = new Reader(body.bytes.subarray(4));
				const field = object(record);
				record.end();
				return field;
			},
		};
	});
	reader.end();
	return items;
}

function readMesh({ bytes }: { bytes: Buffer }) {
	const [item] = meshObjects({ bytes });
	check(item.type === 0x7c890592);
	return meshSurface({ field: item.fields() });
}

export function meshSurface({
	field,
	allowUntextured = false,
}: {
	field: (key: number, tag: number) => Buffer;
	allowUntextured?: boolean;
}) {
	const attr = layout({ bytes: field(0xe167a5fc, 34), allowUntextured });
	const data = vector({ bytes: field(0xd31fda6a, 24), width: 4 });
	const n = data.length / 4 / attr.stride;
	check(Number.isInteger(n) && n >= 3 && n <= 65536);
	const vertices = floats(data);
	const [surface] = records({
		bytes: field(0xbd8ba9b4, 34),
		type: 0x10e638fc,
		limit: 1,
	});
	const elements = vector({ bytes: surface(0x4b568e0b, 22), width: 2 });
	check(
		elements.length >= 6 &&
			elements.length % 6 === 0 &&
			elements.length <= 2097152 &&
			surface(0xe2e0d12d, 3).readUInt32LE() === elements.length / 2
	);
	const indices = new Uint16Array(elements.length / 2);
	for (let i = 0; i < indices.length; i++) {
		indices[i] = elements.readUInt16LE(i * 2);
		check(indices[i] < n);
	}
	const positions = new Float32Array(n * 3);
	const normals = new Float32Array(n * 3);
	const uv = new Float32Array(n * 2);
	for (let i = 0; i < n; i++) {
		const base = i * attr.stride;
		positions.set(
			vertices.subarray(base + attr.position, base + attr.position + 3),
			i * 3
		);
		normals.set(
			vertices.subarray(base + attr.normal, base + attr.normal + 3),
			i * 3
		);
		if (attr.uv !== null)
			uv.set(vertices.subarray(base + attr.uv, base + attr.uv + 2), i * 2);
	}
	return { positions, normals, uv, indices, attr, n, vertices, field };
}

export function decodeRigidMesh({ bytes }: { bytes: Buffer }) {
	const { positions, normals, uv, indices, attr } = readMesh({ bytes });
	check(!attr.skin);
	return { positions, normals, uv, indices };
}

export function decodeSkinnedMesh({ bytes }: { bytes: Buffer }): SkinnedMesh {
	const { positions, normals, uv, indices, attr, n, vertices, field } =
		readMesh({ bytes });
	check(attr.skin !== null);
	const bones = palette(field(0x7c9df43a, 2));
	const joints = new Uint8Array(n * 4);
	const weights = new Float32Array(n * 4);
	for (let i = 0; i < n; i++) {
		const base = i * attr.stride;
		let sum = 0;
		for (let k = 0; k < 4; k++) {
			const id = vertices[base + attr.skin.joint + k];
			const weight = vertices[base + attr.skin.weight + k];
			check(
				Number.isInteger(id) &&
					id >= 0 &&
					id < bones.length &&
					weight >= 0 &&
					weight <= 1
			);
			joints[i * 4 + k] = id;
			weights[i * 4 + k] = weight;
			sum += weight;
		}
		check(Math.abs(sum - 1) < 1e-5);
	}
	return { positions, normals, uv, joints, weights, indices, bones };
}

export function multiplySkinTransforms({
	left,
	right,
}: {
	left: Float32Array;
	right: Float32Array;
}) {
	check(left.length === 16 && right.length === 16);
	const matrix = new Float32Array(16);
	for (let column = 0; column < 16; column += 4) {
		for (let row = 0; row < 4; row++) {
			for (let k = 0; k < 4; k++)
				matrix[column + row] += left[k * 4 + row] * right[column + k];
		}
	}
	check(matrix.every(Number.isFinite));
	return matrix;
}

/** Joint matrices and inverse binds share the same column-major model space. */
export function skinVertices({
	mesh,
	transforms,
}: {
	mesh: SkinnedMesh;
	transforms: ReadonlyMap<string, Float32Array>;
}) {
	const palette = mesh.bones.map(({ name, inverseBind }) => {
		const world = transforms.get(name);
		check(world?.length === 16 && world.every(Number.isFinite));
		return multiplySkinTransforms({ left: world, right: inverseBind });
	});
	const positions = new Float32Array(mesh.positions.length);
	const normals = new Float32Array(mesh.normals.length);
	for (let i = 0; i < mesh.positions.length / 3; i++) {
		for (let k = 0; k < 4; k++) {
			const weight = mesh.weights[4 * i + k];
			if (!weight) continue;
			const m = palette[mesh.joints[4 * i + k]];
			const p = 3 * i;
			for (let row = 0; row < 3; row++) {
				positions[p + row] +=
					weight *
					(m[row] * mesh.positions[p] +
						m[row + 4] * mesh.positions[p + 1] +
						m[row + 8] * mesh.positions[p + 2] +
						m[row + 12]);
				normals[p + row] +=
					weight *
					(m[row] * mesh.normals[p] +
						m[row + 4] * mesh.normals[p + 1] +
						m[row + 8] * mesh.normals[p + 2]);
			}
		}
	}
	return { positions, normals };
}
